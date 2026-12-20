export class WorkspaceHelper {
  static async get<T>(path: string, signal: AbortSignal): Promise<T> {
    const response = await fetch('/api/organizations' + path, {
      signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('Unable to load workspace');
    return response.json();
  }

  private static readonly dateFormat = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  static date(startedAt: string): string {
    return this.dateFormat.format(new Date(startedAt));
  }

  static timestamp(milliseconds: number): string {
    const seconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const clock = [minutes, seconds % 60]
      .map((value) => String(value).padStart(2, '0'))
      .join(':');
    return hours ? hours + ':' + clock : clock;
  }

  static duration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (!hours) return minutes + ' min';
    return hours + ' h' + (rest ? ' ' + rest + ' min' : '');
  }
}
