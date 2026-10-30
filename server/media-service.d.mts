export function lanAddress(interfaces?: unknown): string | null;
export class MediaService {
  constructor(config: any);
  config: any;
  port: number;
  localBaseUrl: string;
  lanBaseUrl: string | null;
  start(): Promise<MediaService>;
  prepare(
    path: string,
    language?: string,
  ): Promise<{
    name: string;
    url: string;
    lanUrl?: string;
    duration: number;
    size: number;
  }>;
  close(): void;
}
