import { handleMonitor } from '../../intelligence/monitor'
import { monitorStore } from '../../intelligence/monitor-store'
export default (req: Request) => handleMonitor(req, monitorStore, process.env.QS_MONITOR_TOKEN)
