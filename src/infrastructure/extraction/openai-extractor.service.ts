import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { extractionConfig } from '../configuration';
import type { ExtractionUsage, StructuredRequest } from './types';
import { openaiResponseValidator } from './validators';
import { StructuredExtractorService } from './structured-extractor.service';

@Injectable()
export class OpenAiExtractorService extends StructuredExtractorService {
  constructor(
    @Inject(extractionConfig.KEY)
    private readonly config: ConfigType<typeof extractionConfig>,
  ) {
    super();
  }

  get version(): string {
    return 'openai-v2:' + this.config.model;
  }

  get enabled(): boolean {
    return this.config.provider === 'openai' && Boolean(this.config.apiKey);
  }

  protected async request(
    request: StructuredRequest,
    signal: AbortSignal,
    recordUsage: (usage: ExtractionUsage) => Promise<void>,
  ): Promise<string> {
    const response = await fetch(this.config.endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      headers: {
        Authorization: 'Bearer ' + this.config.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        store: false,
        instructions: request.instructions,
        input: request.context,
        max_output_tokens: 8192,
        text: {
          format: {
            type: 'json_schema',
            name: request.name,
            strict: true,
            schema: request.schema,
          },
        },
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('OpenAI request failed');
    }
    const result = openaiResponseValidator.parse(await response.json());
    await recordUsage(result.usage);
    const messages = result.output.filter((entry) => entry.type === 'message');
    const content = messages[0]?.content;
    if (
      result.status !== 'completed' ||
      messages.length !== 1 ||
      messages[0].role !== 'assistant' ||
      content?.length !== 1 ||
      content[0].type !== 'output_text' ||
      !content[0].text
    )
      throw new Error('Missing complete structured response');
    return content[0].text;
  }
}
