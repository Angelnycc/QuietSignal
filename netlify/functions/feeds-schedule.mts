import { refreshFeeds } from '../../intelligence/feeds'
import { feedStore } from '../../intelligence/feed-store'

export default async function tick() {
  await refreshFeeds(feedStore())
}
export const config = { schedule: '*/2 * * * *' }
