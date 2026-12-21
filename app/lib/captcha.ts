import { api, ApiError } from "./api";
import type { Challenge, Solution } from "altcha-lib";
export async function registrationProof(): Promise<{ challenge: Challenge; solution: Solution }> {
  try {
    const [challenge, { solveChallenge }] = await Promise.all([
      api<Challenge>("auth/captcha"),
      import("altcha-lib"),
    ]);
    if (challenge.parameters.algorithm !== "PBKDF2/SHA-256") throw new ApiError("captcha_invalid");
    const solution = await solveChallenge({
      challenge,
      timeout: 12_000,
      deriveKey: async (parameters, salt, password) => {
        const key = await crypto.subtle.importKey("raw", new Uint8Array(password), "PBKDF2", false, ["deriveBits"]);
        const bits = await crypto.subtle.deriveBits({
          name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations: parameters.cost,
        }, key, parameters.keyLength * 8);
        return { parameters: {}, derivedKey: new Uint8Array(bits) };
      },
    });
    if (!solution) throw new ApiError("captcha_invalid");
    return { challenge, solution };
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError("captcha_invalid");
  }
}
