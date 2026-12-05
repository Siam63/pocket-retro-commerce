import { layouts, readCsv } from "./csv.js";
import { landedCost } from "./landed.js";

const typeNames = { sale:"Sales",expense:"Expenses",cost:"Product costs" };
const columnNames = { day:"Date",channel:"Channel",reference:"Reference",sku:"SKU",quantity:"Quantity",
  amount:"Amount",tax:"Tax",directCosts:"Order fees and shipping",category:"Category" };

export function initializeWorkspace(ui) {
  const { $,el,input,action,request,list,cad,pretty,today,clock,refresh,loadLedger,configureEntry,period } = ui;

  function form(container) {
    const node = el("form","","report-form");
    $(container).append(node);
    return node;
  }

  function submitButton(label) {
    const button = el("button",label,"primary");
    button.type = "submit";
    return button;
  }

  function notice() {
    const node = el("p");
    node.setAttribute("role","status");
    return node;
  }

  function formValues(node) {
    return Object.fromEntries(new FormData(node));
  }

  for (const [kind,label] of [["sale","Record sale"],["expense","Record expense"]]) {
    $("quick-actions").append(action(label,() => {
      const select = $("entry").elements.kind;
      select.value = kind;
      configureEntry();
      select.focus();
      $("bookkeeping").scrollIntoView({ block:"start" });
    }));
  }

  for (const kind of ["sales","expenses","summary"]) {
    $("exports").append(action("Export " + kind,async () => {
      const selected = period();
      $("export-status").textContent = "Preparing export…";
      try {
        const response = await fetch("/api/export?kind=" + kind + "&period=" + selected,{ cache:"no-store" });
        if (!response.ok || !response.headers.get("Content-Type")?.startsWith("text/csv")) {
          const data = await response.json().catch(() => null);
          throw Error(data?.error || "Export unavailable. Check your Access session.");
        }
        const url = URL.createObjectURL(await response.blob());
        const link = el("a");
        link.href = url;
        link.download = kind + "-" + selected + ".csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url),1000);
        $("export-status").textContent = "Export downloaded.";
      } catch (error) { $("export-status").textContent = error.message; }
    }));
  }

  const imports = form("import-controls");
  const importFields = el("div","","fields");
  const mappingFields = el("div","","fields");
  const importStatus = notice();
  const file = input("CSV file","file",{ type:"file" });
  file.querySelector("input").accept = ".csv,text/csv";
  importFields.append(input("Record type","kind",{ choices:typeNames }),file);
  const importActions = el("div","","actions");
  const previewButton = submitButton("Validate and preview");
  const commitButton = action("Confirm import",commitImport);
  const review = el("label","I reviewed the mapped records.");
  const checked = el("input");
  checked.type = "checkbox";
  review.prepend(checked);
  review.className = "confirmation";
  review.hidden = true;
  importActions.append(previewButton,commitButton,review);
  imports.append(importFields,mappingFields,importActions,importStatus);
  let csv = "";
  let headers = [];
  let verified = null;
  let revision = 0;
  let busy = false;
  previewButton.disabled = true;
  commitButton.disabled = true;

  function resetPreview() {
    revision++;
    verified = null;
    review.hidden = true;
    checked.checked = false;
    commitButton.disabled = true;
    $("import-preview").replaceChildren();
  }

  function mapColumns() {
    mappingFields.replaceChildren();
    if (!headers.length) return;
    for (const key of layouts[imports.elements.kind.value]) {
      const choices = Object.fromEntries([["","Select a column"],...headers.map((name,i) => [String(i),name])]);
      const control = input(columnNames[key],"column-" + key,{ choices });
      const select = control.querySelector("select");
      select.insertBefore(select.querySelector('option[value=""]'),select.firstChild);
      const match = headers.findIndex(name => name.toLowerCase() === key.toLowerCase());
      select.value = match < 0 ? "" : String(match);
      select.onchange = resetPreview;
      mappingFields.append(control);
    }
  }

  imports.elements.kind.onchange = () => {
    resetPreview();
    mapColumns();
    importStatus.textContent = "";
  };
  imports.elements.file.onchange = async () => {
    resetPreview();
    csv = "";
    headers = [];
    mapColumns();
    previewButton.disabled = true;
    importStatus.textContent = "";
    const selected = imports.elements.file.files[0];
    if (!selected) return;
    try {
      if (selected.size > 140000) throw Error("Use a CSV file smaller than 140 KB.");
      const contents = new TextDecoder("utf-8",{ fatal:true }).decode(await selected.arrayBuffer());
      if (imports.elements.file.files[0] !== selected) return;
      headers = readCsv(contents).headers;
      csv = contents;
      mapColumns();
      previewButton.disabled = false;
    } catch (error) {
      if (imports.elements.file.files[0] === selected) importStatus.textContent = error.message;
    }
  };
  checked.onchange = () => { commitButton.disabled = !checked.checked || !verified || busy; };
  imports.onsubmit = async event => {
    event.preventDefault();
    if (!csv || busy) return;
    resetPreview();
    const stamp = revision;
    const kind = imports.elements.kind.value;
    const mapping = Object.fromEntries(layouts[kind].map(key => [
      key,headers[Number(imports.elements["column-" + key].value)]
    ]));
    const candidate = { kind,csv,mapping };
    previewButton.disabled = true;
    importStatus.textContent = "Validating mapped records…";
    try {
      const result = await request("/api/imports/preview",candidate);
      if (stamp !== revision) return;
      const grouped = new Map();
      for (const issue of result.issues) {
        const entry = grouped.get(issue.row) || [];
        entry.push(issue.error);
        grouped.set(issue.row,entry);
      }
      const accepted = new Set(result.records.map(row => row.row));
      const records = result.records.map(row => [
        row.row,row.day,row.scope,row.reference,
        row.payload.items?.map(item => item.quantity + " × " + item.sku).join(", ") || row.payload.category || "—",
        cad(row.cents),row.payload.tax == null ? "—" : cad(row.payload.tax),row.payload.directCosts == null ? "—" : cad(row.payload.directCosts),grouped.get(row.row)?.join(" ") || "Valid"
      ]);
      for (const [row,issues] of grouped) {
        if (!accepted.has(row)) records.push([row,"—","—","—","—","—","—","—",issues.join(" ")]);
      }
      records.sort((a,b) => a[0]-b[0]);
      list("import-preview",["Data row","Date","Scope","Reference","Details","Amount","Tax","Order costs","Validation"],records,"No records");
      importStatus.textContent = result.issues.length ? "Resolve all flagged rows before importing." : result.records.length + " valid records ready for confirmation.";
      if (!result.issues.length) {
        verified = { ...candidate,preview:result.preview };
        review.hidden = false;
      }
    } catch (error) {
      if (stamp === revision) importStatus.textContent = error.message;
    } finally {
      if (csv) previewButton.disabled = false;
    }
  };

  async function commitImport() {
    if (!verified || !checked.checked || busy) return;
    busy = true;
    const controls = Array.from(imports.elements);
    controls.forEach(control => { control.disabled = true; });
    try {
      const result = await request("/api/imports/commit",verified);
      resetPreview();
      imports.reset();
      csv = "";
      headers = [];
      mapColumns();
      importStatus.textContent = result.count + " records imported. The batch was added to the audit history.";
      await Promise.all([refresh(),loadLedger(),loadImports()]);
    } catch (error) {
      resetPreview();
      importStatus.textContent = error.message + " Validate the file again before retrying.";
    } finally {
      controls.forEach(control => { control.disabled = false; });
      previewButton.disabled = !csv;
      commitButton.disabled = true;
      busy = false;
    }
  }

  let batches = [];
  let auditSequence = 0;
  async function loadImports(before = null) {
    const sequence = ++auditSequence;
    try {
      const { rows,next } = await request("/api/imports" + (before === null ? "" : "?before=" + before));
      if (sequence !== auditSequence) return;
      batches = before === null ? rows : [...batches,...rows];
      list("import-audit",["Imported","Type","Records","Batch ID"],batches.map(row => [
        clock.format(new Date(row.recorded_at)),typeNames[row.kind],row.row_count,el("code",row.id)
      ]),"No imports recorded");
      if (next !== null) $("import-audit").append(action("Older imports",() => loadImports(next)));
    } catch (error) {
      if (sequence === auditSequence) $("import-audit").replaceChildren(el("p",error.message));
    }
  }

  const purchases = form("purchase-controls");
  const purchaseFields = el("div","","fields");
  const estimate = el("output","Enter purchase costs to calculate landed cost.");
  estimate.setAttribute("aria-live","polite");
  const purchaseSave = submitButton("Record purchase");
  const expected = input("Expected arrival (optional)","expected",{ type:"date" });
  expected.querySelector("input").required = false;
  purchaseFields.append(
    input("Purchase reference","reference"),input("Supplier","supplier"),input("SKU","sku"),
    input("Purchase date","day",{ type:"date",value:today() }),expected,
    input("Quantity","quantity",{ type:"number",min:1,max:100000,step:"1" }),
    input("Invoice currency","currency",{ choices:{ CAD:"CAD",USD:"USD",EUR:"EUR",GBP:"GBP" } }),
    input("CAD per currency unit","exchangeRate",{ type:"number",min:0.000001,max:999.999999,step:"0.000001",value:1 }),
    input("Invoice merchandise amount","invoice",{ type:"number" }),
    input("Shipping (CAD)","shipping",{ type:"number",value:0 }),
    input("Duties (CAD)","duties",{ type:"number",value:0 })
  );
  purchases.append(purchaseFields,estimate,purchaseSave);
  purchases.oninput = () => {
    try {
      const cost = landedCost(formValues(purchases));
      estimate.textContent = cad(cost.landed) + " landed total · " + cad(cost.unitCost) + " per unit";
    } catch { estimate.textContent = "Landed cost unavailable until quantity, exchange rate and amounts are valid."; }
  };
  purchases.onsubmit = async event => {
    event.preventDefault();
    purchaseSave.disabled = true;
    try {
      await request("/api/procurement",formValues(purchases));
      purchases.reset();
      purchases.oninput();
      $("purchase-status").textContent = "Purchase recorded.";
      await Promise.all([loadPurchases(),refresh()]);
    } catch (error) { $("purchase-status").textContent = error.message; }
    finally { purchaseSave.disabled = false; }
  };

  const confirmation = form("purchase-controls");
  confirmation.hidden = true;
  const confirmLabel = el("p");
  const confirmFields = el("div","","fields");
  const confirmSave = submitButton("Confirm");
  const cancel = action("Cancel",() => { confirmation.hidden = true; });
  confirmation.append(confirmLabel,confirmFields,confirmSave,cancel);

  function showConfirmation(row,operation) {
    const receiving = operation === "receive";
    confirmation.hidden = false;
    confirmLabel.textContent = (receiving ? "Confirm all purchased units received for " : "Reverse ") + row.reference;
    const field = receiving ? input("Receipt date","day",{ type:"date",value:today() }) : input("Correction reason","reason");
    confirmFields.replaceChildren(field);
    field.querySelector("input").focus();
    confirmation.onsubmit = async event => {
      event.preventDefault();
      confirmSave.disabled = true;
      cancel.disabled = true;
      try {
        await request("/api/procurement/" + operation,{ id:row.id,...formValues(confirmation) });
        confirmation.hidden = true;
        $("purchase-status").textContent = receiving ? "Receipt recorded." : "Reversal recorded.";
        await Promise.all([loadPurchases(),refresh()]);
      } catch (error) { $("purchase-status").textContent = error.message; }
      finally {
        confirmSave.disabled = false;
        cancel.disabled = false;
      }
    };
  }

  async function loadPurchases() {
    try {
      const { rows } = await request("/api/procurement");
      list("purchase-list",["Reference","Date","SKU","Supplier / event","Qty","Expected","Unit cost","Landed total","Status","Actions"],rows.map(row => {
        const actions = el("div","","actions");
        if (!row.reversal_of && !row.reversed) {
          if (!row.received && !row.receipt_of && !row.receipt_recorded) {
            actions.append(action("Confirm receipt",() => showConfirmation(row,"receive")));
          }
          if (row.received) {
            actions.append(el("small","Reverse the receipt first."));
          } else {
            actions.append(action("Reverse",() => showConfirmation(row,"reverse")));
          }
        }
        const status = row.reversal_of ? "Reversal" : row.reversed ? "Reversed" : row.receipt_of ? "Receipt" : row.received ? "Received" :
          row.receipt_recorded ? "Receipt reversed · replace purchase to receive again" : "Incoming";
        return [row.reference,row.purchase_day,row.sku,row.payload.supplier || row.payload.reason || "Receipt for #" + row.receipt_of,
          row.payload.quantity == null ? "—" : pretty(row.payload.quantity),row.payload.expected || "—",
          row.payload.unitCost == null ? "—" : cad(row.payload.unitCost),row.payload.landed == null ? "—" : cad(row.payload.landed),status,actions];
      }),"No purchases or receipts recorded");
    } catch (error) { $("purchase-list").replaceChildren(el("p",error.message)); }
  }

  loadImports();
  loadPurchases();
}
