import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, ExternalLink, List, Newspaper } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

type Article = {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  publishedAt: string | null;
  imageUrl?: string | null;
};

export function FeaturedNewsCard({
  title,
  description,
  emptyLabel,
  viewAllLabel,
  readArticleLabel,
  modalDescription,
  language,
}: {
  title: string;
  description: string;
  emptyLabel: string;
  viewAllLabel: string;
  readArticleLabel: string;
  modalDescription: string;
  language: string;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const newsQuery = useQuery({
    queryKey: ['news'],
    queryFn: async () => {
      const response = await fetch('/api/news');
      if (!response.ok) throw new Error('NEWS_UNAVAILABLE');
      const data = (await response.json()) as { articles?: Article[] };
      return data.articles ?? [];
    },
    staleTime: 10 * 60 * 1000,
  });
  const articles = newsQuery.data ?? [];

  const locale = language === 'es' ? 'es-ES' : 'en-US';
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <Newspaper className="size-4 text-muted-foreground" />
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {articles.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 shrink-0 gap-1 px-2 text-xs"
            onClick={() => setDialogOpen(true)}
          >
            <List className="size-4" />
            {viewAllLabel}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {articles.length ? (
          <>
            <div className="divide-y">
              {articles.slice(0, 3).map((article) => (
                <a
                  key={article.id}
                  href={article.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-0"
                >
                  <span className="min-w-0">
                    <span className="block line-clamp-2 text-sm font-medium leading-5 group-hover:text-primary">
                      {article.title}
                    </span>
                    {article.publishedAt && (
                      <time
                        className="mt-1 block text-xs text-muted-foreground"
                        dateTime={article.publishedAt}
                      >
                        {new Date(article.publishedAt).toLocaleDateString(locale, {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </time>
                    )}
                  </span>
                  <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                </a>
              ))}
            </div>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogContent className="max-h-[85vh] max-w-2xl overflow-hidden">
                <DialogHeader>
                  <DialogTitle>{title}</DialogTitle>
                  <DialogDescription>{modalDescription}</DialogDescription>
                </DialogHeader>
                <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-2">
                  {articles.map((article) => (
                    <article
                      key={article.id}
                      className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[132px_minmax(0,1fr)]"
                    >
                      {article.imageUrl && (
                        <img
                          src={article.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-28 w-full rounded-md bg-muted object-cover sm:h-24"
                        />
                      )}
                      <div className="min-w-0">
                        {article.publishedAt && (
                          <time
                            className="mb-1 block text-xs text-muted-foreground"
                            dateTime={article.publishedAt}
                          >
                            {new Date(article.publishedAt).toLocaleDateString(locale, {
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            })}
                          </time>
                        )}
                        <h3 className="text-sm font-semibold leading-5">{article.title}</h3>
                        <p className="mt-1 line-clamp-3 text-xs leading-5 text-muted-foreground">
                          {article.excerpt}
                        </p>
                        <a
                          href={article.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          {readArticleLabel}
                          <ExternalLink className="size-3" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        )}
      </CardContent>
    </Card>
  );
}
