import { canadianShippingSummary } from '../shipping-policy.js?v=5b8bbba56e31';
import { damagedReturn, returnPolicy } from '../return-policy-data.js?v=0f7c326e48f2';
import { hardwareFAQs } from '../device-specs-data.js?v=f3ec73e95865';

// Approved FAQ copy for the Shopify and legacy storefronts.
export const groups = [
  {
    "id": "consoles",
    "title": "Consoles & Gaming",
    "note": "Hardware, colours and getting started",
    "entries": [
      {
        "id": "hardware",
        "category": "consoles",
        "question": "What hardware comes with the R36S Original?",
        "answer": "The R36S Original uses the original Dual RAM configuration, an RK3326 chipset, ArkOS 2.0 and a 3.5-inch display.",
        "href": "/consoles#why-genuine",
        "linkText": "Why genuine matters",
        "aliases": [
          "is this a genuine r36s",
          "is the r36s genuine",
          "is this one of those cheap knockoffs",
          "what makes this different from a clone",
          "what chipset does it use",
          "does it use arkos"
        ],
        "keywords": [
          "genuine r36s",
          "original hardware",
          "rk3326 chipset"
        ]
      },
      {
        "id": "ram",
        "category": "consoles",
        "question": "Does Dual RAM mean the console has two SD card slots?",
        "answer": "No. Dual RAM refers to two RAM chips on the device motherboard. It does not mean two removable SD card slots.",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "storage",
        "category": "consoles",
        "question": "What storage is included?",
        "answer": "Every console comes with a 64GB microSD card. Emulators are included. Add games you have the rights to. Performance varies by game and system.",
        "aliases": [
          "what storage and games are included",
          "do the consoles come with games pre-installed",
          "does it come with games",
          "are games included",
          "what size memory card does it come with",
          "how big is the memory card"
        ],
        "keywords": []
      },
      {
        "id": "setup",
        "category": "consoles",
        "question": "How do I get started with an R36S?",
        "answer": "Charge the device as directed and follow the included setup instructions. Contact us if you need help getting started.",
        "aliases": [],
        "keywords": [],
        "legacy": {
          "question": "Are the R36S consoles ready to play out of the box?",
          "answer": "Emulators are included. Add games you have the rights to. Performance varies by game and system. Charge the device as directed, then add your games to the microSD card."
        }
      },
      {
        "id": "systems",
        "category": "consoles",
        "question": "Which retro gaming systems can the R36S play?",
        "answer": "It supports compatible PlayStation, PSP and Nintendo 64 titles alongside classic systems. Performance varies by game and settings.",
        "href": "/contact",
        "linkText": "Ask about compatibility",
        "aliases": [
          "does this run psp games",
          "what gaming systems are supported",
          "can i play ps1 games",
          "does it support n64",
          "can it run psp"
        ],
        "keywords": [
          "psp games",
          "playstation games",
          "gaming systems",
          "n64 games"
        ]
      },
      {
        "id": "manage-games",
        "category": "consoles",
        "question": "Can I add or remove games?",
        "answer": "Yes. You can manage compatible game files using the console microSD card and a computer with a suitable reader. Back up your card first and only add games you are entitled to use.",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "saves",
        "category": "consoles",
        "question": "Can I save my game progress?",
        "answer": "Many included emulators support in-game saves or save states, depending on the game and platform. Save features vary between systems.",
        "aliases": [
          "can i save my progress",
          "are save states supported",
          "can i save games"
        ],
        "keywords": [
          "save progress",
          "save states",
          "save game progress"
        ]
      },
      {
        "id": "colours",
        "category": "consoles",
        "question": "What colours are available?",
        "answer": "The R36S Original comes in 12 colours. Check the colour selector for live availability.",
        "href": "/consoles",
        "linkText": "Choose a colour",
        "aliases": [
          "what colors are available",
          "how many colours are there"
        ],
        "keywords": [
          "available colours",
          "colour options"
        ]
      },
      {
        "id": "offline",
        "category": "consoles",
        "question": "Do I need Wi-Fi to play?",
        "answer": "Offline play depends on the game and emulator. Network features depend on the device configuration and accessories.",
        "aliases": [
          "can i play without wifi"
        ],
        "keywords": [],
        "legacy": {
          "question": "Do I need Wi-Fi to play?",
          "answer": "Offline play depends on the game and emulator. Any network-based features depend on the particular device configuration and accessories."
        }
      },
      {
        "id": "own-card",
        "category": "consoles",
        "question": "Can I use my own microSD card?",
        "answer": "You can use compatible cards, but setting up the operating system and game files requires care. Make a backup before changing cards, as incompatible or incorrectly prepared cards can prevent the console from booting. Problems caused by your own card are not covered by our hardware guarantee.",
        "aliases": [],
        "keywords": []
      }
    ]
  },
  {
    "id": "shipping",
    "title": "Shipping & Orders",
    "note": "Costs, tracking, pickup and delivery",
    "entries": [
      {
        "id": "international",
        "category": "shipping",
        "question": "Do you ship internationally?",
        "answer": "Not right now. Online orders ship within Canada only.",
        "aliases": [],
        "keywords": [],
        "legacy": {
          "question": "Do you ship internationally?",
          "answer": "Shipping is planned for Canada and the United States. Contact us to ask about a destination while ordering is paused."
        }
      },
      {
        "id": "rates",
        "category": "shipping",
        "question": "How much does shipping cost?",
        "answer": canadianShippingSummary,
        "href": "/shipping-returns",
        "linkText": "Shipping details",
        "aliases": [
          "what is the shipping price",
          "what does delivery cost"
        ],
        "keywords": [
          "shipping rates",
          "shipping cost"
        ],
        "legacy": {
          "question": "How much does shipping cost?",
          "answer": canadianShippingSummary,
          "href": "/shipping-returns",
          "linkText": "Shipping details"
        }
      },
      {
        "id": "free-shipping",
        "category": "shipping",
        "question": "Do you offer free shipping?",
        "answer": canadianShippingSummary,
        "aliases": ["what is the canadian free shipping threshold", "is shipping free over 150 dollars"],
        "keywords": [],
        "legacy": {
          "question": "Do you offer free shipping?",
          "answer": canadianShippingSummary
        }
      },
      {
        "id": "dispatch",
        "category": "shipping",
        "question": "When will my order ship?",
        "answer": "Dispatch depends on product availability and processing. Tracking is shared once your package is dispatched.",
        "aliases": [],
        "keywords": [],
        "legacy": {
          "question": "When will my order ship?",
          "answer": "For an existing order, contact us with your order details. New orders are paused while we restock."
        }
      },
      {
        "id": "delivery",
        "category": "shipping",
        "question": "How long does delivery take?",
        "answer": "Canadian orders usually arrive in about 2 weeks (9 to 10 business days). Delivery times vary based on your destination, carrier service and customs processing where applicable. Use the tracking information to follow your shipment after dispatch.",
        "aliases": [
          "how long does shipping take",
          "how long will delivery take",
          "how long does shipping take to arrive",
          "what is the delivery time"
        ],
        "keywords": [
          "delivery time",
          "shipping time",
          "delivery take"
        ]
      },
      {
        "id": "tracking",
        "category": "shipping",
        "question": "Will I receive a tracking number?",
        "answer": "Yes. Our shipping options are tracked. Your tracking details are provided after your order is dispatched.",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "pickup",
        "category": "shipping",
        "question": "Can I pick up my order locally?",
        "answer": "Local pickup can be arranged in Ajax, Ontario. Contact us before ordering to coordinate availability and a pickup time.",
        "href": "/contact",
        "linkText": "Arrange pickup",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "sold-out",
        "category": "shipping",
        "question": "Why does an item show SOLD OUT?",
        "answer": "Popular colours and accessories can sell out between restocks. The product page reflects the availability recorded in our inventory system. Check back for updates or contact us about a specific item.",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "customs",
        "category": "shipping",
        "question": "Are international customs fees included?",
        "answer": "Import duties, taxes or customs-processing fees may apply depending on your destination and its rules. These are separate from Pocket Retro shipping charges unless explicitly stated at checkout.",
        "aliases": [],
        "keywords": []
      }
    ]
  },
  {
    "id": "returns",
    "title": "Warranty & Returns",
    "note": "Coverage and how we support your purchase",
    "entries": [
      {
        "id": "warranty",
        "category": "returns",
        "question": "Do your consoles have a warranty?",
        "answer": "Yes. Every R36S console includes a one-year voluntary hardware guarantee for manufacturing-related defects, including faulty buttons and display defects such as dead pixels. The memory card that comes with your console is also covered if it is faulty.",
        "href": "/shipping-returns",
        "linkText": "Read the policy",
        "aliases": [
          "is there a warranty",
          "how long is the hardware warranty"
        ],
        "keywords": []
      },
      {
        "id": "warranty-exclusions",
        "category": "returns",
        "question": "What is not covered by the hardware guarantee?",
        "answer": "Accidental damage, drops, liquid damage, and modified or altered devices are not covered by the voluntary guarantee. Neither are memory card problems caused by changes you make, such as using your own card or adding games or files incorrectly. This does not limit applicable consumer rights.",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "damaged",
        "category": "returns",
        "question": "What if my item arrives damaged or defective?",
        "answer": damagedReturn + " " + returnPolicy.damagedShipping + " " + returnPolicy.rights,
        "href": "/shipping-returns#returns",
        "linkText": "Read the return policy",
        "aliases": ["what if i receive the wrong product", "who pays return shipping for a defective device"],
        "keywords": []
      },
      {
        "id": "returns",
        "category": "returns",
        "question": "Can I return an item if I change my mind?",
        "answer": [returnPolicy.introduction, returnPolicy.condition, returnPolicy.accessories, returnPolicy.instructions].join(" "),
        "href": "/shipping-returns#returns",
        "linkText": "Read the return policy",
        "aliases": ["can i return it if i change my mind", "what is the 14 day money back guarantee", "can i return an opened device"],
        "keywords": []
      },
      {
        id: 'return-shipping',
        category: 'returns',
        question: 'Who pays return shipping?',
        answer: [returnPolicy.satisfactionShipping, returnPolicy.damagedShipping].join(' '),
        href: '/shipping-returns#returns',
        linkText: 'Read the return policy',
        aliases: ['are original shipping fees refunded', 'who pays to ship a return'],
        keywords: [],
      },
      {
        id: 'return-refund',
        category: 'returns',
        question: 'How long does a refund take?',
        answer: returnPolicy.refund,
        href: '/shipping-returns#returns',
        linkText: 'Read the return policy',
        aliases: ['when will i get my refund', 'how long does refund processing take'],
        keywords: [],
      },
      {
        id: 'international-returns',
        category: 'returns',
        question: 'Does the guarantee apply to international orders?',
        answer: [returnPolicy.international, returnPolicy.rights].join(' '),
        href: '/shipping-returns#returns',
        linkText: 'Read the return policy',
        aliases: ['can international customers return a device', 'will import duties be refunded'],
        keywords: [],
      },
      {
        "id": "warranty-request",
        "category": "returns",
        "question": "How do I request warranty support?",
        "answer": "Use the Contact Us page and provide your order details, a description of the problem and any relevant photos or video. We will review the issue and discuss next steps.",
        "href": "/contact",
        "linkText": "Get support",
        "aliases": [],
        "keywords": []
      }
    ]
  },
  {
    "id": "accessories",
    "title": "Accessories & Savings",
    "note": "Bundles, add-ons and special offers",
    "entries": [
      {
        "id": "bundles",
        "category": "accessories",
        "question": "Do you offer accessory bundle deals?",
        "answer": "Yes. The 2-Player Bundle is two R36S Original consoles in any two colours for $140 CAD, a saving of $14. It cannot be combined with a discount code. The Protected Bundle is $109.99 CAD. It includes an R36S Original in your choice of colour, a hard-shell carrying case, a black silicone cover and one tempered glass screen protector.",
        "href": "/gaming-bundles",
        "linkText": "See the bundles",
        "aliases": [],
        "keywords": [],
        "legacy": {
          "question": "Do you offer accessory bundle deals?",
          "answer": "Yes. With an eligible console purchase, you can add the carrying-case-and-two-screen-protector set for $10 CAD extra, saving $5.00 compared with its $15.00 individual price. The offer depends on availability.",
          "href": "/consoles",
          "linkText": "View editions"
        }
      },
      {
        "id": "voucher",
        "category": "accessories",
        "question": "Can I use an existing Pocket Retro voucher?",
        "answer": "Contact us about an existing referral or voucher. Shopify confirms eligible discount codes at checkout.",
        "href": "/contact",
        "linkText": "Ask about a voucher",
        "aliases": [],
        "keywords": [],
        "legacy": {
          "question": "What does the No Box discount mean?",
          "answer": "Selected consoles labeled No Box qualify for an extra 10% discount because they are supplied without their original retail packaging. This is a product-specific offer, not a shipping or checkout option."
        }
      },
      {
        "id": "referral",
        "category": "accessories",
        "question": "How does the $5 referral reward work?",
        "answer": "Contact us about an existing referral or a previously issued $5 CAD voucher while we move to Shopify checkout.",
        "href": "/shipping-returns",
        "linkText": "Referral information",
        "aliases": [],
        "keywords": [],
        "legacy": {
          "question": "How does the $5 referral reward work?",
          "answer": "Refer a friend to Pocket Retro. After their qualifying purchase is completed and verified, you can claim a single-use $5 CAD voucher for a future purchase. Contact us about an existing voucher while ordering is paused.",
          "href": "/shipping-returns",
          "linkText": "Referral information"
        }
      },
      {
        "id": "accessories",
        "category": "accessories",
        "question": "Can I buy accessories without purchasing a console?",
        "answer": "Yes. Our Accessories page has R36S cases, controller and headset stands, a desk mat and Switch cases. They ship free within Canada and usually take 1 to 3 weeks.",
        "href": "/accessories",
        "linkText": "Shop accessories",
        "aliases": [],
        "keywords": [],
        "legacy": {
          "question": "Can I buy accessories without purchasing a console?",
          "answer": "You can browse cases, screen protectors and SD card readers now. Ask us about availability while ordering is paused.",
          "href": "/consoles",
          "linkText": "Browse accessories"
        }
      },
      {
        "id": "accessory-fit",
        "category": "accessories",
        "question": "Are accessories compatible with every handheld?",
        "answer": "Our R36S accessories are intended for the listed device and dimensions. Check each product description before ordering, especially if your handheld is a different model.",
        "aliases": [],
        "keywords": []
      }
    ]
  },
  {
    "id": "help",
    "title": "Setup & Troubleshooting",
    "note": "Answers to common technical questions",
    "entries": [
      {
        "id": "power",
        "category": "help",
        "question": "My console won't turn on. What should I try?",
        "answer": "Start by charging the device with a compatible cable and power source, then try powering it on again. If there is still no response, contact us with your order information and a short video of the issue.",
        "href": "/contact",
        "linkText": "Contact support",
        "aliases": [
          "my console will not turn on"
        ],
        "keywords": []
      },
      {
        "id": "black-screen",
        "category": "help",
        "question": "Why is my screen black when I power on the R36S?",
        "answer": "A black screen can have several causes, including low charge or a problem with the system memory card. Avoid repeatedly removing the card while the console is powered on. If basic charging and restart checks do not help, contact us before attempting a reflash.",
        "href": "/contact",
        "linkText": "Get troubleshooting help",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "failed-card",
        "category": "help",
        "question": "What if my SD card stops working?",
        "answer": "First, power the console off fully. A damaged or improperly configured card may prevent startup or hide games. Keep a backup of your original files where possible. If the card that came with your console is faulty, our one-year hardware guarantee covers it. Problems caused by using your own card, or by adding games or files incorrectly, are not covered. Contact us either way and we can help you work out the cause.",
        "href": "/contact",
        "linkText": "Ask for help",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "add-games",
        "category": "help",
        "question": "How do I add games to my R36S?",
        "answer": "Use a compatible microSD reader and computer, back up the card, and place legally obtained, compatible game files in the correct system folders. Folder structure and supported formats differ by emulator and firmware.",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "screen-protector",
        "category": "help",
        "question": "How do I apply a tempered-glass screen protector?",
        "answer": "Clean and dry the screen, align the protector carefully before lowering it, and gently press from the centre outward to remove trapped air. Check the listed dimensions for compatibility before applying.",
        "aliases": [],
        "keywords": []
      },
      {
        "id": "support",
        "category": "help",
        "question": "What if I still need help with my order or device?",
        "answer": "We are happy to help. Send a message through our Contact Us page with your order information and a clear description of your question.",
        "href": "/contact",
        "linkText": "Contact Pocket Retro",
        "aliases": [],
        "keywords": []
      }
    ]
  },
  {
    id: 'device-specs',
    title: 'Device Specifications',
    note: 'Hardware, ports, firmware and compatibility',
    entries: hardwareFAQs,
  }
];

export function faqGroups(legacy = false) {
  return groups.map(group => ({ ...group, entries: group.entries.map(entry =>
    legacy && entry.legacy ? { ...entry, href: undefined, linkText: undefined, ...entry.legacy } : entry) }));
}
