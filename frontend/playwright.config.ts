import { defineConfig } from "@playwright/test";

const screens = [
  { name: "desktop", width: 1920, height: 1080, touch: false },
  { name: "notebook", width: 1366, height: 768, touch: false },
  { name: "projector", width: 1280, height: 720, touch: false },
  { name: "tablet", width: 768, height: 1024, touch: true },
  { name: "mobile", width: 390, height: 844, touch: true },
  { name: "mobile-small", width: 360, height: 800, touch: true },
];

export default defineConfig({
  testDir: "./tests",
  outputDir: "/tmp/retorna-e2e",
  workers: 2,
  use: { baseURL: "http://frontend:3000" },
  projects: screens.map(({ name, width, height, touch }) => ({
    name,
    use: { viewport: { width, height }, isMobile: touch, hasTouch: touch },
  })),
});
