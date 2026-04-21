'use strict'

const DEFAULT_RETRIES = 3
const BASE_DELAY_MS   = 1000

/**
 * Executes fn() with exponential backoff retry.
 * Throws the last error if all retries are exhausted.
 */
async function withRetry(fn, retries = DEFAULT_RETRIES) {
  let lastErr
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      if (attempt < retries) {
        await sleep(BASE_DELAY_MS * Math.pow(2, attempt))
      }
    }
  }
  throw lastErr
}

/**
 * Executes fn() with a timeout. Throws if it doesn't complete in timeoutMs.
 */
async function withTimeout(fn, timeoutMs = 30000) {
  return Promise.race([
    fn(),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Operation timed out after ${timeoutMs}ms`)), timeoutMs)
    )
  ])
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

module.exports = { withRetry, withTimeout }
