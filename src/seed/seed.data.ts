import { Priority, Role } from '../common/enums.js';

/**
 * Demonstration data. These passwords are for local demos only, not real credentials.
 * Category IDs after seeding: 1 Electrical, 2 Plumbing, 3 IT Support, 4 Furniture.
 */
export const SEED_CATEGORIES = [
  {
    name: 'Electrical',
    description:
      'Lights, sockets, wiring, breakers and other electrical faults.',
  },
  {
    name: 'Plumbing',
    description:
      'Leaking pipes, blocked drains, taps, washrooms and water supply.',
  },
  {
    name: 'IT Support',
    description:
      'Projectors, lab computers, Wi-Fi and campus network problems.',
  },
  {
    name: 'Furniture',
    description:
      'Broken chairs, desks, cupboards, whiteboards and door fittings.',
  },
] as const;

export const SEED_PASSWORD = 'Password123';

export const SEED_USERS = [
  {
    key: 'dispatcher',
    fullName: 'Sana Dispatcher',
    email: 'dispatcher@fixflow.test',
    role: Role.DISPATCHER,
    categories: [],
  },
  {
    key: 'tech1',
    fullName: 'Ali Electrician',
    email: 'tech.ali@fixflow.test',
    role: Role.TECHNICIAN,
    categories: ['Electrical', 'IT Support'],
  },
  {
    key: 'tech2',
    fullName: 'Bilal Plumber',
    email: 'tech.bilal@fixflow.test',
    role: Role.TECHNICIAN,
    categories: ['Plumbing', 'Furniture'],
  },
  {
    key: 'tech3',
    fullName: 'Hamza Network',
    email: 'tech.hamza@fixflow.test',
    role: Role.TECHNICIAN,
    categories: ['IT Support'],
  },
  {
    key: 'req1',
    fullName: 'Ayesha Student',
    email: 'ayesha@fixflow.test',
    role: Role.REQUESTER,
    categories: [],
  },
  {
    key: 'req2',
    fullName: 'Usman Faculty',
    email: 'usman@fixflow.test',
    role: Role.REQUESTER,
    categories: [],
  },
] as const;

export type SeedUserKey = (typeof SEED_USERS)[number]['key'];

/** Each request is created through RequestsService so history and rules stay consistent. */
export interface SeedRequest {
  owner: SeedUserKey;
  category: (typeof SEED_CATEGORIES)[number]['name'];
  title: string;
  description: string;
  building: string;
  room: string;
  priority: Priority;
  /** Workflow to replay after creation. */
  flow: Array<'assign' | 'start' | 'resolve' | 'close' | 'cancel'>;
  technician?: SeedUserKey;
  feedback?: { rating: number; comment?: string };
}

export const SEED_REQUESTS: SeedRequest[] = [
  {
    owner: 'req1',
    category: 'IT Support',
    priority: Priority.HIGH,
    title: 'Projector not turning on',
    description:
      'The ceiling projector in the lecture hall shows no power light at all.',
    building: 'Academic Block A',
    room: 'A-101',
    flow: [],
  },
  {
    owner: 'req1',
    category: 'Plumbing',
    priority: Priority.MEDIUM,
    title: 'Leaking pipe under sink',
    description:
      'Water is leaking under the washroom sink and the floor stays wet all day.',
    building: 'Hostel 2',
    room: 'Washroom 3',
    flow: ['assign'],
    technician: 'tech2',
  },
  {
    owner: 'req1',
    category: 'Electrical',
    priority: Priority.LOW,
    title: 'Flickering tube light',
    description:
      'One tube light in the library reading area keeps flickering every few seconds.',
    building: 'Library',
    room: 'Reading Hall',
    flow: ['assign', 'start', 'resolve', 'close'],
    technician: 'tech1',
    feedback: { rating: 5, comment: 'Fixed quickly, thank you.' },
  },
  {
    owner: 'req2',
    category: 'IT Support',
    priority: Priority.HIGH,
    title: 'Lab network is down',
    description:
      'None of the computers in the software lab can connect to the campus network.',
    building: 'CS Block',
    room: 'Lab 4',
    flow: ['assign', 'start'],
    technician: 'tech3',
  },
  {
    owner: 'req2',
    category: 'Furniture',
    priority: Priority.LOW,
    title: 'Broken chair in office',
    description:
      'The office chair has a broken wheel base and is not safe to sit on anymore.',
    building: 'Admin Block',
    room: 'Room 12',
    flow: ['assign', 'start', 'resolve'],
    technician: 'tech2',
  },
  {
    owner: 'req2',
    category: 'Electrical',
    priority: Priority.MEDIUM,
    title: 'Socket sparking in classroom',
    description:
      'The wall socket near the teacher desk gave sparks when a laptop charger was plugged in.',
    building: 'Academic Block B',
    room: 'B-204',
    flow: ['cancel'],
  },
];
