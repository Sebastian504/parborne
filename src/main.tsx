import { render } from 'preact';
import { browserChannel, handOver } from './coachLink';
import { HandedOver } from './ui/CoachLinkNotice';
import { Wiped, Wiping } from './ui/Wipe';
import { wipe, WIPE_KEY } from './wipe';
import './ui/styles.css';

/** The link in the address, taken off the address bar so a reload or the back button does not apply it again */
function takeHash(): string {
  const hash = location.hash.slice(1);
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  return hash;
}

const app = document.getElementById('app')!;
const channel = browserChannel();

/** "Delete all data in this browser" was clicked in this tab (FR-36.5): before anything starts */
async function deleteData(): Promise<void> {
  render(<Wiping />, app);
  try {
    await wipe({ channel, blocked: () => render(<Wiping blocked />, app) });
  } catch (e) {
    sessionStorage.removeItem(WIPE_KEY);
    render(<Wiping error={e instanceof Error ? e.message : String(e)} />, app);
    return;
  }
  sessionStorage.clear();
  location.reload();
}

async function start(): Promise<void> {
  // A trainer accepts one Bluetooth connection, so a tab opened with a coach link hands it to the
  // tab that is already open, and then does nothing, not even load the app (FR-16.8)
  const launchHash = takeHash();
  if (launchHash && channel && (await handOver(channel, launchHash))) {
    render(<HandedOver />, app);
  } else {
    const { boot } = await import('./boot');
    boot(channel, launchHash, takeHash);
  }
}

if (sessionStorage.getItem(WIPE_KEY)) await deleteData();
else if (new URLSearchParams(location.search).has('wiped')) render(<Wiped />, app);
else await start();
