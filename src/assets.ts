import { AssetType, defineAssets } from "@iwsdk/core";
export default defineAssets({
  dashboard: {
    type: AssetType.UIKitML,
    name: "Dashboard",
    url: import.meta.env.BASE_URL + "ui/dashboard.uikitml",
  },
});
