/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

// Bundled in place of google-auth-library. @google/genai is kept only for its
// shared content types and enums; the 10Router build never creates a Google
// client, so any attempt to authenticate against Google fails loudly.
export class GoogleAuth {
  constructor() {
    throw new Error('Google authentication is not available in 10Router.');
  }
}

export default { GoogleAuth };
