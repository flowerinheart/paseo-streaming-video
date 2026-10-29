export class MediaService {
  constructor(config: any);
  start(): Promise<MediaService>;
  prepare(
    path: string,
    language?: string,
  ): Promise<{ name: string; url: string; duration: number; size: number }>;
  close(): void;
}
