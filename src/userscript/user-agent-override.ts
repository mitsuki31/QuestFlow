import { ELECTRON_USER_AGENT } from "../constants";
import { logger } from "../utils";

(function() {
  try {
    Object.defineProperty(navigator, 'userAgent', {
      get: function() {
        return ELECTRON_USER_AGENT;
      },
      configurable: true
    });

    Object.defineProperty(navigator, 'platform', {
      get: function() {
        return 'Win32';
      },
      configurable: true
    });

    logger.info('User-Agent override active:', { 'User-Agent': ELECTRON_USER_AGENT });
  } catch (error) {
    logger.error('Failed to override user agent:', error);
  }
})();
