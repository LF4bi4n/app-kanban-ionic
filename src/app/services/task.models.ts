export const BOARD_COLUMNS = [
  { id: 'todo-column', label: 'Pendientes' },
  { id: 'inprogress-column', label: 'En progreso' },
  { id: 'review-column', label: 'En revisión' },
  { id: 'done-column', label: 'Terminadas' }
] as const;

export type ColumnId = typeof BOARD_COLUMNS[number]['id'];
export type Priority = 'Low' | 'Medium' | 'High';

export interface Task {
  client_id: string;
  title: string;
  summary: string | null;
  details: string | null;
  columna: ColumnId;
  priority_level: Priority;
  due_date: string | null;
  assignee_name: string | null;
  photo: string | null;
}

export interface User {
  id: number;
  username: string;
}

export interface LoginResponse {
  user: User;
  token: string;
}

export interface Session extends LoginResponse {
  baseUrl: string;
}

export type TaskMutation =
  | { id: string; method: 'POST' | 'PUT'; task: Task }
  | { id: string; method: 'DELETE'; clientId: string };

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
