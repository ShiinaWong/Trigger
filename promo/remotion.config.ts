import { Config } from '@remotion/cli/config';
Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
// 12 tabs: same speed as 16 in benchmarks (plateau), less memory pressure
Config.setConcurrency(12);
// Cap the Rust compositor's frame cache. Default (half of free RAM, ~7.7GB) + Chrome tabs ran the
// machine low on memory mid-render -> "Could not extract frame from compositor: Request closed".
Config.setOffthreadVideoCacheSizeInBytes(2 * 1024 * 1024 * 1024);
// Use Remotion's bundled Chrome Headless Shell (node_modules/.remotion). The system chrome.exe
// renders ~3x slower (8 fps vs 24-27 fps on the same frames) — do not point this back at it.
