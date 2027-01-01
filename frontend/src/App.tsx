import { PlayerPage } from "./availability/PlayerPage";
import { playerLinkPath } from "./availability/playerLink";
import { CoachApp } from "./CoachApp";
import { useFragment, usePath } from "./navigation";

export function App() {
  const path = usePath();
  const fragment = useFragment();

  if (path === playerLinkPath)
    return <PlayerPage key={fragment} token={fragment} />;
  return <CoachApp path={path} />;
}
