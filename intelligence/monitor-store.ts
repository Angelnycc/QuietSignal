import { getStore } from '@netlify/blobs'
import type { Store } from './monitor'
export function monitorStore(): Store {
  const store = getStore({ name: 'quietsignal-public-health', consistency: 'strong' })
  return {
    load: () => store.get('recent-v1', { type: 'json' }),
    save: async (items) => {
      await store.setJSON('recent-v1', items)
    },
  }
}
