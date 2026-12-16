// /more: the phone menu as a page, for an old link or a bookmark. The phone bar opens the same menu
// as a sheet (PhoneMenu.tsx).
import { PageHead } from "../ui";
import { PhoneMenu } from "./PhoneMenu";

export function MorePage() {
  return (
    <div className="page">
      <PageHead title="Menu" />
      <PhoneMenu />
    </div>
  );
}
