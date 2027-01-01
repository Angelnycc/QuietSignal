import { serveFeed } from '../../intelligence/feeds'
import { feedStore } from '../../intelligence/feed-store'

export default (req: Request) => serveFeed(req, feedStore)
