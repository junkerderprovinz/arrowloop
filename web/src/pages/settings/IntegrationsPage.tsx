import { Stack } from '../../components/Shell'
import { VpnCard } from './VpnCard'

/**
 * Integrations holds the VPNs this engine's jobs can go through, set up by
 * picking a brand. The fortress stands on Pairing, beside the group it takes
 * along.
 */
export function IntegrationsPage() {
  return (
    <Stack>
      <VpnCard hueIndex={0} />
    </Stack>
  )
}
