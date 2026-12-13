import { PoolClient } from 'pg';

/** Starting data, inserted only when the products table is empty. */

const SEED_PRODUCTS = [
  {
    id: 1,
    name: 'Malware Triage USB Stick',
    category: 'malware-analysis',
    description:
      'Hardware write-blocked USB drive used for safe static malware inspection and testing files in isolated lab environments.',
    price: 35,
    compareAtPrice: 42,
    tag: 'MALWARE ANALYSIS',
    imageUrl: 'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=600&q=80',
    stock: 25,
    rating: 4.8,
    reviewCount: 64,
    highlights: ['Physical write-block switch', '64 GB, USB 3.2', 'Pre-loaded open-source triage toolkit'],
    useCase: 'Static analysis in an air-gapped lab VM',
  },
  {
    id: 2,
    name: 'RF Signal Sender & SDR Module',
    category: 'hardware-tools',
    description:
      'Educational sub-GHz radio frequency sender and receiver for learning wireless signal analysis and communication protocols.',
    price: 49,
    tag: 'RF TOOL',
    imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=600&q=80',
    stock: 15,
    rating: 4.6,
    reviewCount: 38,
    highlights: ['300–928 MHz receive range', 'Low-power, licence-free bands only', 'Works with GNU Radio & URH'],
    useCase: 'Learning modulation on your own test devices',
  },
  {
    id: 3,
    name: 'Ethernet Packet Tap Tool',
    category: 'network-tools',
    description: 'Simple passive network tap used to capture traffic and practice network inspection using Wireshark.',
    price: 29,
    tag: 'PACKET CAPTURE',
    imageUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=600&q=80',
    stock: 30,
    rating: 4.7,
    reviewCount: 51,
    highlights: ['Passive 10/100 tap, no power needed', 'Fails open — never drops the link', 'Pocket-sized aluminium case'],
    useCase: 'Watching your home-lab traffic in Wireshark',
  },
  {
    id: 4,
    name: 'Cyber Security Blue Team T-Shirt',
    category: 'apparel',
    description: 'Comfortable cotton t-shirt with clean cyber security logo for students and analysts.',
    price: 25,
    tag: 'APPAREL',
    imageUrl: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=600&q=80',
    stock: 40,
    rating: 4.9,
    reviewCount: 112,
    highlights: ['220 gsm organic cotton', 'Pre-shrunk, unisex fit', 'Sizes S–XXL'],
    useCase: 'CTF weekends and SOC night shifts',
  },
  {
    id: 5,
    name: 'Cyber Security Analyst Cap',
    category: 'apparel',
    description: 'Black cotton baseball cap with embroidered security terminal text.',
    price: 20,
    tag: 'APPAREL',
    imageUrl: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=600&q=80',
    stock: 35,
    rating: 4.5,
    reviewCount: 27,
    highlights: ['Embroidered `$ whoami` logo', 'Adjustable strap', 'One size'],
    useCase: 'Everyday wear for defenders',
  },
  {
    id: 6,
    name: 'Hardware Security Key (FIDO2)',
    category: 'security-hardware',
    description: 'USB hardware key for two-factor authentication and access control practice.',
    price: 45,
    compareAtPrice: 55,
    tag: 'SECURITY HARDWARE',
    imageUrl: 'https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=600&q=80',
    stock: 4,
    rating: 4.9,
    reviewCount: 89,
    highlights: ['FIDO2 / WebAuthn / U2F', 'USB-A + NFC', 'Phishing-resistant sign-in'],
    useCase: 'Locking down your own accounts',
  },
  {
    id: 7,
    name: 'Raspberry Pi SOC Sensor Kit',
    category: 'network-tools',
    description:
      'Pi 4 (4 GB) in a clear case with a pre-flashed SD card running Suricata IDS and Pi-hole. Build a mini security operations centre for your home network.',
    price: 89,
    compareAtPrice: 99,
    tag: 'BLUE TEAM',
    imageUrl: '/assets/products/soc-sensor-kit.jpg',
    stock: 18,
    rating: 4.9,
    reviewCount: 73,
    highlights: ['Suricata IDS + Pi-hole DNS filtering', 'Step-by-step SOC lab guide', 'Gigabit ethernet, 32 GB SD'],
    useCase: 'Detecting threats on your own home network',
  },
  {
    id: 8,
    name: 'Wi-Fi Audit Adapter (Monitor Mode)',
    category: 'network-tools',
    description:
      'Dual-band USB Wi-Fi adapter with monitor mode support for Kali and Wireshark. For auditing the security of networks you own or have written permission to test.',
    price: 39,
    tag: 'WIRELESS AUDIT',
    imageUrl: '/assets/products/wifi-audit-adapter.jpg',
    stock: 22,
    rating: 4.6,
    reviewCount: 58,
    highlights: ['2.4 / 5 GHz, dual antennas', 'Monitor mode on Linux', 'Ships with a written-permission template'],
    useCase: 'Checking your own Wi-Fi for weak settings',
  },
  {
    id: 9,
    name: 'Managed Lab Switch (Port Mirroring)',
    category: 'network-tools',
    description:
      '8-port gigabit managed switch with VLANs and SPAN port mirroring. Segment your home lab and copy traffic to an IDS sensor.',
    price: 59,
    tag: 'NETWORK LAB',
    imageUrl: '/assets/products/lab-switch.jpg',
    stock: 14,
    rating: 4.7,
    reviewCount: 41,
    highlights: ['802.1Q VLANs', 'SPAN / port mirroring', 'Fanless metal case'],
    useCase: 'Isolating lab VMs from your home network',
  },
  {
    id: 10,
    name: 'USB Data Blocker (2-Pack)',
    category: 'security-hardware',
    description:
      'Inline USB adapters that pass power but cut the data lines, so public charging ports cannot talk to your phone (stops "juice jacking").',
    price: 12,
    tag: 'PRIVACY',
    imageUrl: '/assets/products/usb-data-blocker.jpg',
    stock: 60,
    rating: 4.8,
    reviewCount: 134,
    highlights: ['Power only, no data pins', 'Up to 2.4 A charging', 'Keyring-sized'],
    useCase: 'Charging safely at airports and cafés',
  },
  {
    id: 11,
    name: 'Encrypted Keypad USB Drive',
    category: 'security-hardware',
    description:
      'Hardware AES-256 encrypted flash drive unlocked with an on-device PIN. Works on any OS with no software, and wipes itself after repeated wrong PINs.',
    price: 79,
    compareAtPrice: 95,
    tag: 'ENCRYPTION',
    imageUrl: '/assets/products/encrypted-keypad-drive.jpg',
    stock: 9,
    rating: 4.8,
    reviewCount: 46,
    highlights: ['Hardware AES-256-XTS', 'Brute-force self-wipe', '32 GB, USB 3.2'],
    useCase: 'Carrying evidence and reports safely',
  },
  {
    id: 12,
    name: 'Faraday Privacy Pouch',
    category: 'security-hardware',
    description:
      'Signal-blocking pouch lined with shielding fabric. Blocks Wi-Fi, Bluetooth, cellular, GPS and RFID for phones and car key fobs.',
    price: 22,
    tag: 'PRIVACY',
    imageUrl: '/assets/products/faraday-pouch.jpg',
    stock: 45,
    rating: 4.7,
    reviewCount: 88,
    highlights: ['Double-layer shielding', 'Fits phones up to 6.9"', 'Stops key-fob relay attacks'],
    useCase: 'Device-free meetings and protecting car keys',
  },
  {
    id: 13,
    name: 'Webcam Privacy Covers (3-Pack)',
    category: 'security-hardware',
    description:
      'Ultra-thin 0.7 mm sliding covers for laptop, tablet and phone cameras. Stick on once and slide shut when you are not on a call.',
    price: 8,
    tag: 'PRIVACY',
    imageUrl: '/assets/products/webcam-covers.jpg',
    stock: 120,
    rating: 4.6,
    reviewCount: 210,
    highlights: ['0.7 mm, laptop lid still closes', 'Residue-free adhesive', '3 covers per pack'],
    useCase: 'Everyday camera privacy',
  },
  {
    id: 14,
    name: 'UART / JTAG Hardware Debug Adapter',
    category: 'hardware-tools',
    description:
      'USB-C adapter for UART, SPI, I2C and JTAG with jumper leads. Learn embedded security by reading the serial console of your own routers and dev boards.',
    price: 34,
    tag: 'HARDWARE HACKING',
    imageUrl: '/assets/products/debug-adapter.jpg',
    stock: 20,
    rating: 4.5,
    reviewCount: 33,
    highlights: ['UART / SPI / I2C / JTAG', '1.8 V – 5 V logic', 'Works with OpenOCD'],
    useCase: 'Firmware labs on devices you own',
  },
  {
    id: 15,
    name: 'Blue Team Field Manual',
    category: 'books',
    description:
      'Pocket reference of incident response commands for Windows, Linux and network defence, organised around the NIST Cybersecurity Framework.',
    price: 18,
    tag: 'BOOK',
    imageUrl: '/assets/products/field-manual.jpg',
    stock: 50,
    rating: 4.8,
    reviewCount: 97,
    highlights: ['Identify · Protect · Detect · Respond · Recover', 'Windows, Linux & network commands', 'Pocket-sized, lay-flat binding'],
    useCase: 'Quick reference on a SOC shift',
  },
  {
    id: 16,
    name: 'Malware Analysis Lab Guide',
    category: 'books',
    description:
      'Hands-on course book for safe static and dynamic analysis: build an isolated lab VM, then work through real samples with Ghidra, x64dbg and Wireshark.',
    price: 45,
    tag: 'BOOK',
    imageUrl: '/assets/products/malware-lab-guide.jpg',
    stock: 25,
    rating: 4.9,
    reviewCount: 62,
    highlights: ['Isolated-lab setup chapter first', 'Ghidra, x64dbg, Wireshark', 'Pairs with the Triage USB Stick'],
    useCase: 'Self-study for malware analysis',
  },
  {
    id: 17,
    name: 'Blue Team Hoodie',
    category: 'apparel',
    description:
      'Heavyweight 400 gsm black cotton hoodie with an embroidered acid-green shield. Warm enough for the server room.',
    price: 48,
    tag: 'APPAREL',
    imageUrl: '/assets/products/blue-team-hoodie.jpg',
    stock: 30,
    rating: 4.9,
    reviewCount: 76,
    highlights: ['400 gsm brushed cotton', 'Embroidered shield', 'Sizes S–XXL'],
    useCase: 'CTF nights and cold server rooms',
  },
];

const SEED_REVIEWS = [
  {
    rating: 5,
    comment: 'The write-blocked triage drive made setting up our university static analysis lab painless. Clean build, solid switch.',
    author: 'F. Malik',
    tag: 'Threat Analyst',
    productId: 1,
    daysAgo: 3,
  },
  {
    rating: 5,
    comment: "The blue team tee is top quality. Heavy fabric, didn't shrink, and the print still looks new after a semester.",
    author: 'S. Ahmed',
    tag: 'Incident Responder',
    productId: 4,
    daysAgo: 9,
  },
  {
    rating: 4,
    comment: 'Great for seeing signals from my own garage remote in URH. Range is modest, which is fine for a learning kit.',
    author: 'A. Khan',
    tag: 'Security Researcher',
    productId: 2,
    daysAgo: 14,
  },
];

export async function seed(client: PoolClient): Promise<boolean> {
  const { rows } = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM products');
  if (rows[0].n > 0) return false;

  for (const p of SEED_PRODUCTS) {
    await client.query(
      `INSERT INTO products (id, name, category, description, price, compare_at_price, tag, image_url,
                             stock, rating, review_count, highlights, use_case)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [p.id, p.name, p.category, p.description, p.price, p.compareAtPrice ?? null, p.tag, p.imageUrl,
       p.stock, p.rating, p.reviewCount, p.highlights, p.useCase],
    );
  }
  // Explicit ids above don't advance the sequence, so move it past them.
  await client.query(`SELECT setval(pg_get_serial_sequence('products', 'id'), (SELECT max(id) FROM products))`);

  for (const r of SEED_REVIEWS) {
    await client.query(
      `INSERT INTO reviews (rating, comment, author, tag, product_id, created_at)
       VALUES ($1, $2, $3, $4, $5, now() - make_interval(days => $6))`,
      [r.rating, r.comment, r.author, r.tag, r.productId, r.daysAgo],
    );
  }

  const order = await client.query<{ id: number }>(
    `INSERT INTO orders (order_number, first_name, last_name, email, address, city,
                         shipping_method, shipping_label, shipping_price, subtotal, discount, total, status)
     VALUES ('VOID-7701', 'Faizan', 'Tariq', 'faizan@securitylab.edu', 'Cyber Defense Lab 402, AU', 'Islamabad',
             'standard', 'Standard (3–5 days)', 5, 70, 0, 75, 'CONFIRMED')
     RETURNING id`,
  );
  await client.query(
    `INSERT INTO order_items (order_id, product_id, name, price, quantity, line_total) VALUES
       ($1, 4, 'Cyber Security Blue Team T-Shirt', 25, 1, 25),
       ($1, 6, 'Hardware Security Key (FIDO2)', 45, 1, 45)`,
    [order.rows[0].id],
  );

  await client.query(`INSERT INTO newsletter_subscribers (email) VALUES ('insider@voidizvaccum.com')`);
  return true;
}
