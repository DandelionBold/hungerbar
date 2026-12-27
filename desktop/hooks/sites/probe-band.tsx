// /hb probe in the band (probe.ts holds the checks, the answers and the strip): the strip, the question and the app's
// own buttons, one check at a time, then the summary.
import type { Elements, EngineInterface, RenderElement } from 'claude-code'

import { answerProbe, CHECKS, probeStep, probeStrip, probeSummary, stopProbe } from './probe.ts'

/** The probe in the band: the strip, the question, the app's own buttons. */
export function probeBand($: EngineInterface, ui: Elements['desktop']): RenderElement {
  const { Box, Button, Svg, Text } = ui
  const pic = probeStrip()
  const at = probeStep() ?? 0
  if (at >= CHECKS.length) {
    return (
      <Box flexDirection="column" gap={1}>
        <Text key="hb-probe-done">{`Probe done. ${probeSummary()}`}</Text>
        <Box flexDirection="row">
          <Button key="hb-probe-close" variant="primary" onPress={() => void stopProbe($).catch(() => undefined)}>Done</Button>
        </Box>
      </Box>
    )
  }
  const c = CHECKS[at]!
  return (
    <Box flexDirection="column" gap={1}>
      <Box justifyContent="center">
        <Svg source={pic.source} alt={pic.alt} width={pic.w} height={pic.h} isInteractive />
      </Box>
      <Text key="hb-probe-ask">{`Check ${at + 1} of ${CHECKS.length}: ${c.ask}`}</Text>
      <Box flexDirection="row" columnGap={1}>
        <Button key="hb-probe-yes" variant="primary" onPress={() => void answerProbe($, true).catch(() => undefined)}>Yes</Button>
        <Button key="hb-probe-no" onPress={() => void answerProbe($, false).catch(() => undefined)}>No</Button>
        {c.skip ? <Button key="hb-probe-skip" onPress={() => void answerProbe($, null).catch(() => undefined)}>{c.skip}</Button> : null}
        <Button key="hb-probe-stop" role="dismiss" onPress={() => void stopProbe($).catch(() => undefined)}>Stop</Button>
      </Box>
    </Box>
  )
}
