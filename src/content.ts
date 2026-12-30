/** All site copy, carried over from the original Sky Bliss website. */

export const EMAIL = 'info@skyblisscontainerline.com';

export const navLinks = [
  { label: 'Home', href: '#home' },
  { label: 'About', href: '#about' },
  { label: 'Services', href: '#services' },
  { label: 'Network', href: '#network' },
  { label: 'Tracking', href: '/track.html' },
  { label: 'Contact', href: '#contact' },
];

export const highlights = [
  { title: 'Trusted & Reliable', desc: 'Committed to safe, timely delivery of every shipment across international waters.' },
  { title: 'Global Reach', desc: 'Connecting Indian ports to major destinations across Asia, Europe, and beyond.' },
  { title: 'Customer First', desc: 'Dedicated support team ensuring seamless communication throughout the shipping process.' },
  { title: 'Quality Service', desc: 'Professional handling and documentation for hassle-free international trade.' },
];

export type ServiceId = 'ocean' | 'air' | 'inland' | 'customs' | 'forwarding' | 'warehousing';

export const services: { id: ServiceId; title: string; desc: string; tags: string[]; side: 'left' | 'right' }[] = [
  {
    id: 'ocean',
    title: 'Ocean Freight',
    desc: 'Full Container Load (FCL) and Less than Container Load (LCL) shipping services connecting Indian ports to international destinations.',
    tags: ['FCL', 'LCL', 'Reefer'],
    side: 'left',
  },
  {
    id: 'air',
    title: 'Air Freight',
    desc: 'Time-sensitive cargo solutions with air freight services for urgent shipments requiring fast delivery across the globe.',
    tags: ['Express', 'Charter', 'Cargo'],
    side: 'right',
  },
  {
    id: 'inland',
    title: 'Inland Transportation',
    desc: 'Door-to-port and port-to-door transportation services, ensuring seamless connectivity from origin to destination.',
    tags: ['Road', 'Rail', 'Multimodal'],
    side: 'left',
  },
  {
    id: 'customs',
    title: 'Customs Clearance',
    desc: 'Expert documentation and customs brokerage services, handling all regulatory requirements for smooth international trade.',
    tags: ['Import', 'Export', 'Docs'],
    side: 'right',
  },
  {
    id: 'forwarding',
    title: 'Freight Forwarding',
    desc: 'End-to-end freight management, coordinating multiple transport modes to deliver your cargo efficiently and cost-effectively.',
    tags: ['Door-to-Door', 'Multi-modal'],
    side: 'left',
  },
  {
    id: 'warehousing',
    title: 'Warehousing',
    desc: 'Secure warehousing and distribution solutions at key locations, with inventory management and order fulfillment support.',
    tags: ['Storage', 'Distribution'],
    side: 'right',
  },
];

export const reasons = [
  { title: 'Timely Deliveries', desc: 'We prioritize on-time performance and keep you informed at every stage of the journey.' },
  { title: 'Cargo Safety', desc: 'Your goods are handled with care, with proper packaging guidance and insurance support.' },
  { title: 'Dedicated Support', desc: 'Our team is available to answer your queries and provide real-time shipment updates.' },
  { title: 'Competitive Rates', desc: 'Transparent pricing with no hidden charges. We find the most cost-effective solutions.' },
  { title: 'Full Transparency', desc: 'Complete visibility into your shipments, from booking confirmation to final delivery.' },
  { title: 'Fast Processing', desc: 'Quick documentation turnaround and streamlined customs clearance processes.' },
];

export type Port = { name: string; lat: number; lon: number; origin: boolean };

export const ports: Port[] = [
  { name: 'Mumbai', lat: 19.4, lon: 72.8, origin: true },
  { name: 'Chennai', lat: 13.1, lon: 80.3, origin: true },
  { name: 'Nhava Sheva', lat: 18.2, lon: 73.2, origin: true },
  { name: 'Rotterdam', lat: 51.9, lon: 4.1, origin: false },
  { name: 'Hamburg', lat: 53.5, lon: 9.9, origin: false },
  { name: 'Singapore', lat: 1.3, lon: 103.8, origin: false },
  { name: 'Dubai', lat: 25.0, lon: 55.1, origin: false },
  { name: 'Colombo', lat: 6.9, lon: 79.8, origin: false },
  { name: 'Shanghai', lat: 31.2, lon: 121.6, origin: false },
  { name: 'Felixstowe', lat: 52.0, lon: 1.3, origin: false },
];

/** [origin, destination] indexes into `ports`. */
export const routes: [number, number][] = [
  [0, 3], [0, 4], [0, 5], [0, 6], [1, 5], [1, 7], [2, 8], [2, 9],
];

export const serviceOptions = [
  { value: 'ocean', label: 'Ocean Freight' },
  { value: 'ocean-fcl', label: 'Ocean Freight — FCL' },
  { value: 'ocean-lcl', label: 'Ocean Freight — LCL' },
  { value: 'air', label: 'Air Freight' },
  { value: 'inland', label: 'Inland Transportation' },
  { value: 'customs', label: 'Customs Clearance' },
  { value: 'forwarding', label: 'Freight Forwarding' },
  { value: 'warehousing', label: 'Warehousing' },
  { value: 'other', label: 'Other' },
];

export const footerLinks: Record<string, { label: string; href: string }[]> = {
  Services: services.map(s => ({ label: s.title, href: `#${s.id}` })),
  Company: [
    { label: 'About Us', href: '#about' },
    { label: 'Our Network', href: '#network' },
    { label: 'Contact', href: '#contact' },
  ],
  Support: [
    { label: 'Track Shipment', href: '/track.html' },
    { label: 'Get a Quote', href: '#contact' },
  ],
};

/** Stops on the journey, in scroll order. Each id matches a `data-scene` element. */
export const scenes = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About Sky Bliss' },
  { id: 'values', label: 'How we work' },
  { id: 'services', label: 'Our Services' },
  { id: 'ocean', label: 'Ocean Freight' },
  { id: 'air', label: 'Air Freight' },
  { id: 'inland', label: 'Inland Transportation' },
  { id: 'customs', label: 'Customs Clearance' },
  { id: 'forwarding', label: 'Freight Forwarding' },
  { id: 'warehousing', label: 'Warehousing' },
  { id: 'network', label: 'Global Network' },
  { id: 'tracking', label: 'Shipment Tracking' },
  { id: 'why', label: 'Why Sky Bliss' },
  { id: 'contact', label: 'Contact Us' },
] as const;

export type SceneId = (typeof scenes)[number]['id'];
