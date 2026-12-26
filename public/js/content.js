import { api } from './api.js';
/** Textes du site (valeurs par défaut + modifications faites depuis /admin). */
export async function getContent() {
  try { return (await api.get('/api/content')).content; } catch { return {}; }
}
