import type { PuppeteerNode } from "puppeteer-core";

declare module "puppeteer-extra" {
  const puppeteer: PuppeteerNode & {
    use: (plugin: any) => void;
  };
  export default puppeteer;
}
