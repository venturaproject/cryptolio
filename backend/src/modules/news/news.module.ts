import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Logger,
  Module,
  OnModuleInit,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { XMLParser } from 'fast-xml-parser';
import { Repository } from 'typeorm';
import { IsIn } from 'class-validator';
import { AdminGuard, SessionGuard } from '../auth.module';
import { SystemSetting } from '../system-setting.entity';
import { AuthModule } from '../auth.module';

type NewsArticle = {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  publishedAt: string | null;
  imageUrl: string | null;
  featured?: boolean;
};

const FEED_URL = 'https://es.beincrypto.com/feed';
const parser = new XMLParser({ ignoreAttributes: false, cdataPropName: 'cdata' });

class UpdateNewsSettingsDto {
  @IsIn([4, 8, 12, 24])
  refreshHours!: number;
}

function text(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'cdata' in value) {
    return String((value as { cdata: unknown }).cdata);
  }
  return '';
}

function plainText(value: unknown): string {
  return text(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function feedImageUrl(value: unknown): string | null {
  const candidates = Array.isArray(value) ? value : [value];
  for (const candidate of candidates) {
    const rawUrl =
      typeof candidate === 'string'
        ? candidate
        : candidate && typeof candidate === 'object'
          ? String((candidate as Record<string, unknown>)['@_url'] ?? '')
          : '';
    if (!rawUrl) continue;
    try {
      const url = new URL(rawUrl);
      if (url.protocol === 'https:') return url.toString();
    } catch {
      // Ignore malformed image URLs in the feed.
    }
  }
  return null;
}

@Injectable()
export class NewsFeedService implements OnModuleInit {
  private readonly logger = new Logger(NewsFeedService.name);
  private articles: NewsArticle[] = [];
  private updatedAt: string | null = null;
  private inFlight = false;
  private refreshHours = 8;
  private lastAttemptAt = 0;

  constructor(
    @InjectRepository(SystemSetting) private readonly settings: Repository<SystemSetting>,
  ) {}

  onModuleInit() {
    void this.loadSettingsAndRefresh();
  }

  private async loadSettingsAndRefresh() {
    const setting = await this.settings.findOne({ where: { key: 'news.refreshHours' } });
    const savedHours = Number(setting?.value);
    if ([4, 8, 12, 24].includes(savedHours)) this.refreshHours = savedHours;
    await this.refresh();
  }

  getSnapshot() {
    return { articles: this.articles, updatedAt: this.updatedAt };
  }

  setRefreshHours(hours: number) {
    this.refreshHours = hours;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async refreshIfDue() {
    if (Date.now() - this.lastAttemptAt >= this.refreshHours * 60 * 60 * 1000) {
      await this.refresh();
    }
  }

  async refresh() {
    if (this.inFlight) return;
    this.inFlight = true;
    this.lastAttemptAt = Date.now();
    try {
      const response = await fetch(FEED_URL, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`RSS feed returned ${response.status}`);
      const xml = await response.text();
      const parsed = parser.parse(xml) as {
        rss?: { channel?: { item?: unknown | unknown[] } };
        feed?: { entry?: unknown | unknown[] };
      };
      const rawItems = parsed.rss?.channel?.item ?? parsed.feed?.entry ?? [];
      const items = (Array.isArray(rawItems) ? rawItems : [rawItems]) as Record<string, unknown>[];
      const articles = items
        .map((item): NewsArticle | null => {
          const title = plainText(item.title);
          const rawLink = item.link;
          const url =
            typeof rawLink === 'string'
              ? rawLink
              : rawLink && typeof rawLink === 'object'
                ? String((rawLink as Record<string, unknown>)['@_href'] ?? '')
                : '';
          const excerpt = plainText(item.description ?? item.summary ?? item['content:encoded']);
          const encodedContent = text(item['content:encoded']);
          const contentImage = encodedContent.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
          const imageUrl =
            feedImageUrl(item['media:thumbnail']) ??
            feedImageUrl(item['media:content']) ??
            feedImageUrl(item.enclosure) ??
            feedImageUrl(contentImage);
          const rawDate = item.pubDate ?? item.published ?? item.updated;
          if (!title || !url.startsWith('https://es.beincrypto.com/')) return null;
          const parsedDate = rawDate ? new Date(String(rawDate)) : null;
          const categories = Array.isArray(item.category) ? item.category : [item.category];
          return {
            id: url,
            title,
            url,
            excerpt: excerpt.slice(0, 240),
            imageUrl,
            publishedAt:
              parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toISOString() : null,
            featured: categories.some((category) => plainText(category) === "Editor's Pick"),
          };
        })
        .filter((article): article is NewsArticle => article !== null)
        // This is a new array created from the feed response, so in-place sorting is safe here.
        // oxlint-disable-next-line unicorn(no-array-sort)
        .sort(
          (left, right) =>
            Number(right.featured) - Number(left.featured) ||
            (Date.parse(right.publishedAt ?? '') || 0) - (Date.parse(left.publishedAt ?? '') || 0),
        )
        .slice(0, 8);
      if (!articles.length) throw new Error('RSS feed contained no valid articles');
      this.articles = articles;
      this.updatedAt = new Date().toISOString();
    } catch (error) {
      this.logger.warn(
        `Could not refresh BeInCrypto RSS feed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    } finally {
      this.inFlight = false;
    }
  }
}

@Controller('news')
class NewsController {
  constructor(private readonly feed: NewsFeedService) {}

  @Get()
  getNews() {
    return this.feed.getSnapshot();
  }
}

@Controller('v1/admin/settings/news')
@UseGuards(SessionGuard, AdminGuard)
class NewsSettingsController {
  constructor(
    @InjectRepository(SystemSetting) private readonly settings: Repository<SystemSetting>,
    private readonly feed: NewsFeedService,
  ) {}

  @Get()
  async getSettings() {
    const setting = await this.settings.findOne({ where: { key: 'news.refreshHours' } });
    return { refreshHours: Number(setting?.value ?? 8) };
  }

  @Patch()
  async updateSettings(@Body() body: UpdateNewsSettingsDto) {
    if (![4, 8, 12, 24].includes(Number(body.refreshHours))) {
      throw new BadRequestException('NEWS_REFRESH_INTERVAL_INVALID');
    }
    const refreshHours = Number(body.refreshHours);
    await this.settings.save(
      this.settings.create({ key: 'news.refreshHours', value: String(refreshHours) }),
    );
    this.feed.setRefreshHours(refreshHours);
    return { refreshHours };
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([SystemSetting]), AuthModule],
  controllers: [NewsController, NewsSettingsController],
  providers: [NewsFeedService],
})
export class NewsModule {}
