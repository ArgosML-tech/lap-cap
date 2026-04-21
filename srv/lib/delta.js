'use strict'

/**
 * Returns the delta start point for an extraction.
 * If an explicit deltaFrom is provided, use it.
 * If the scenario has a lastRunAt, use that.
 * Otherwise return null (= full load).
 */
function computeDeltaFrom(scenario, explicitDeltaFrom) {
  if (explicitDeltaFrom) return new Date(explicitDeltaFrom)
  if (scenario.lastRunAt) return new Date(scenario.lastRunAt)
  return null
}

module.exports = { computeDeltaFrom }
