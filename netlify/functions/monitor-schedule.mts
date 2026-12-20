import { collect } from '../../intelligence/monitor'
import { monitorStore } from '../../intelligence/monitor-store'
export default async function tick() {
  await collect(monitorStore(), 'schedule')
}
export const config = { schedule: '2-59/5 * * * *' }
