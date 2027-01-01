import { setupReview } from './review'
const displayReview = setupReview()
displayReview(true)
function quick() {
  if (location.hash === '#quick' && !document.querySelector('dialog[open]'))
    document.getElementById('qr-quick')!.click()
}
quick()
window.addEventListener('hashchange', quick)
