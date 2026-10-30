export interface TunnelConfig {
  host: string;
  remotePort: number;
  sshPath: string;
  args?: string[];
}
export interface GatewayConfig {
  host: string | null;
  user: string;
  port: number;
  socketDir: string;
  serverId: string | null;
  sshPath: string;
  keyFile: string;
  knownHosts: string;
  proxy: string | null;
  node?: string;
  args?: string[];
  publicBaseUrl: string | null;
}
export interface StreamingVideoConfig {
  home: string;
  port?: number;
  lan: boolean;
  gateway: GatewayConfig | null;
  publicBaseUrl: string | null;
  publicPath: string;
  localBaseUrl: string | null;
  allowedRoots: string[];
  cacheDir: string;
  cacheBudget: number;
  ffmpegPath: string;
  ffprobePath: string;
  diagnosticsPath?: string;
  tunnel: TunnelConfig | null;
}
export const HOSTED_RELAY: string;
export const DEFAULT_PORT: number;
export function paseoHome(env?: Record<string, string | undefined>): string;
export function relayBaseUrl(
  paseoConfig: unknown,
  env?: Record<string, string | undefined>,
): string | null;
export function readServerId(home: string): Promise<string | null>;
export function loadConfig(
  env?: Record<string, string | undefined>,
): Promise<StreamingVideoConfig>;
export function resolvePublicBaseUrl(
  config: StreamingVideoConfig,
  env?: Record<string, string | undefined>,
): Promise<string | null>;
