import { aggregateResponse } from "../../_restock-report.js";
export const onRequestGet = ({ request, env }) => aggregateResponse(request, env);
