// The catalogue identifies the RK3326, two RAM chips and ArkOS 2.0.
// Revision-sensitive figures below describe the R36S platform, not a measured shipment.
export const specs = {
  processor: ['Processor (SoC)', 'Rockchip RK3326, quad-core ARM Cortex-A35, up to 1.5 GHz'],
  graphics: ['Graphics (GPU)', 'Mali-G31 MP2'],
  ram: ['RAM', '1GB total DDR3L, typically two 512MB chips'],
  screen: ['Display', '3.5-inch IPS LCD'],
  resolution: ['Resolution', '640 × 480 pixels'],
  aspect: ['Aspect ratio', '4:3'],
  size: ['Size', 'About 13 × 8.3 × 3.5 cm (5.1 × 3.3 × 1.4 in)'],
  weight: ['Weight', 'About 187 g (6.6 oz)'],
  battery: ['Battery', 'Rechargeable lithium-ion. R36S units typically use 3,000–3,200 mAh packs; capacity can vary by batch.'],
  playtime: ['Battery life', 'Estimated 4–8 hours, depending on game load, brightness and usage.'],
  charging: ['Charging', 'USB-C. Charge time varies by power source and battery condition.'],
  slots: ['Storage', 'Dual microSD card slots'],
  supportedStorage: ['Supported storage', 'Typically 16GB–256GB microSD cards. Compatibility depends on the card, slot and setup.'],
  replaceableStorage: ['Expandable storage', 'Replaceable microSD cards'],
  chargingPort: ['Charging port', 'USB-C'],
  accessoryPort: ['Accessory port', 'USB-C OTG for compatible accessories and adapters'],
  headphones: ['Headphone jack', '3.5mm wired headphone jack'],
  wifi: ['Wi-Fi', 'No built-in Wi-Fi. Compatible external USB Wi-Fi adapters may be supported.'],
  bluetooth: ['Bluetooth', 'No built-in Bluetooth.'],
  audio: ['Audio', 'Built-in mono speaker'],
  directional: ['Directional controls', 'D-pad and dual analog sticks'],
  actions: ['Action buttons', 'ABXY'],
  shoulders: ['Shoulder buttons', 'L1, L2, R1 and R2'],
  controls: ['Additional controls', 'Start, Select, Function and volume controls'],
  software: ['Operating system', 'Linux-based ArkOS 2.0'],
  firmware: ['Alternative firmware', 'Community builds of ROCKNIX, KNULLI, AmberELEC and dArkOS may be available. Check firmware and display compatibility for your board revision before installing.'],
  strengths: ['Emulation strengths', 'Classic 8-bit and 16-bit consoles, handhelds, arcade systems and PlayStation 1'],
  advanced: ['Advanced emulation', 'Compatible lighter Nintendo 64, Dreamcast, Nintendo DS and PSP titles. Performance varies by game and settings.'],
  limits: ['Performance limitations', 'Demanding 3D titles may need emulator adjustments or may run below full speed.'],
};

export const specGroups = [
  ['Core Hardware', ['processor', 'graphics', 'ram', 'screen', 'resolution', 'aspect', 'size', 'weight', 'battery', 'playtime', 'charging']],
  ['Storage, Ports & Connectivity', ['slots', 'supportedStorage', 'replaceableStorage', 'chargingPort', 'accessoryPort', 'headphones', 'wifi', 'bluetooth', 'audio']],
  ['Controls, Software & Emulation', ['directional', 'actions', 'shoulders', 'controls', 'software', 'firmware', 'strengths', 'advanced', 'limits']],
];

export const highlights = [
  ['cpu', '1.5 GHz', 'Quad-core processor'],
  ['memory-stick', '1GB', 'Dual RAM configuration'],
  ['monitor', '3.5″', 'IPS display'],
  ['battery-charging', '4–8 hours', 'Estimated playtime'],
];

export const performance = [
  ['gamepad-2', 'Ideal for', ['Classic 8-bit and 16-bit consoles', 'Classic handheld systems', 'Retro arcade games']],
  ['shield-check', 'Generally performs well', ['PlayStation 1', 'Compatible 2D and lighter 3D titles']],
  ['zap', 'Performance varies by title', ['Nintendo 64', 'PlayStation Portable', 'Nintendo DS', 'Dreamcast']],
];

const hardwareQuestions = [
  ['ram', 'How much RAM does the R36S have?', ['how much memory does it have', 'what is the ram capacity']],
  ['processor', 'What processor does it use?', ['what cpu is in it', 'what processor does the r36s have']],
  ['playtime', 'How long does the battery last?', ['what is the battery life', 'how many hours can i play']],
  ['bluetooth', 'Does it have Bluetooth?', ['does the r36s have bluetooth', 'is bluetooth built in']],
  ['wifi', 'Does it support Wi-Fi?', ['does it have built in wifi', 'can i use a wifi adapter']],
  ['screen', 'What size is the screen?', ['how big is the screen', 'what size is the display']],
  ['supportedStorage', 'Can I upgrade the SD card?', ['can i upgrade the microsd card', 'what size sd card can i use']],
  ['headphones', 'Does it have a headphone jack?', ['can i plug in headphones', 'does it support wired headphones']],
  ['advanced', 'Can it run Dreamcast games?', ['can the r36s play dreamcast', 'does it run nintendo ds games']],
  ['software', 'What operating system does it use?', ['what os is installed', 'what firmware comes with it']],
];

export const hardwareFAQs = hardwareQuestions.map(([key, question, aliases]) => ({
  id: 'spec-' + key,
  category: 'device-specs',
  question,
  answer: specs[key][1],
  aliases,
  keywords: [],
  href: '/consoles#device-specs',
  linkText: 'View Device Specifications',
}));
