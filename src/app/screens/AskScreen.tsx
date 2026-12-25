// Ask (phone app): HomesConnect's own AI property assistant, the same one as
// the website's /search page (src/components/ChatPanel.tsx, which searches
// the live listings through /.netlify/functions/chat), filling the screen
// between the header and the tab bar. The WhatsApp bot is one tap away.
import Seo from '../../lib/seo';
import { WA_LINK } from '../../lib/constants';
import ChatPanel from '../../components/ChatPanel';
import { ScreenHeader } from '../AppShell';
import { ChatIcon } from '../icons';

export default function AskScreen() {
  return (
    <div>
      <Seo title="Ask HomesConnect | Property search" description="Ask the HomesConnect property assistant: an area, a budget, bedrooms or features." path="/ask" noindex />
      <ScreenHeader
        title="Ask"
        sub="Searches homes listed on HomesConnect"
        right={
          <a href={WA_LINK} target="_blank" rel="noreferrer" className="h-11 px-3 rounded-full bg-[#25D366] flex items-center gap-1.5 text-[13px] font-bold text-white flex-none">
            <ChatIcon size={15} /> WhatsApp
          </a>
        }
      />
      <div className="px-3 pt-3" style={{ height: 'calc(100dvh - 92px - 72px - env(safe-area-inset-top) - env(safe-area-inset-bottom))' }}>
        <ChatPanel
          variant="floating"
          className="h-full"
          placeholder="e.g. 3 bed house in Mossel Bay"
          suggestions={['3 bed house under R2.5m', 'Vacant land in Albertinia', 'Homes with a pool', 'Apartment in George']}
        />
      </div>
    </div>
  );
}
