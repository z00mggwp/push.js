import { Push } from './push.js';

export default new Push(typeof window !== 'undefined' ? window : globalThis);
