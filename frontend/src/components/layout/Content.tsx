import { TABS } from "../../App.interface";
import Assets from "../../pages/Assets";
import Expenses from "../../pages/Expenses";
import Investments from "../../pages/Investments";
import HomeScreen from "../../pages/HomeScreen/HomeScreen";
import Settings from "../../pages/Settings";

type ContentProps = {
  selectedTab: TABS;
  userId: string;
  onNavigate: (tab: TABS) => void;
};
export const Content = (props: ContentProps) => {
  switch (props.selectedTab) {
    case TABS.HOME:
      return (
        <div>
          <HomeScreen userId={props.userId} onOpenSettings={() => props.onNavigate(TABS.SETTINGS)} />
        </div>
      );
    case TABS.EXPENSES:
      return <Expenses />;
    case TABS.ASSETS:
      return <Assets />;
    case TABS.INVESTMENTS:
      return <Investments />;
    case TABS.SETTINGS:
      return <Settings userId={props.userId} />;
    case TABS.SUPPORT:
      return <div>Support</div>;
    default:
      return <div>Home</div>;
  }
};
export default Content;
