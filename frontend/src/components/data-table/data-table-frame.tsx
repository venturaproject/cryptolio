import type { ReactNode } from 'react';
import type { Table as TableInstance } from '@tanstack/react-table';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';

type DataTableFrameProps<TData> = {
  table: TableInstance<TData>;
  title: ReactNode;
  description?: ReactNode;
  toolbar?: ReactNode;
  beforeCard?: ReactNode;
  children: ReactNode;
  showPagination?: boolean;
  cardId?: string;
  cardClassName?: string;
};

export function DataTableFrame<TData>({
  table,
  title,
  description,
  toolbar,
  beforeCard,
  children,
  showPagination = true,
  cardId,
  cardClassName,
}: DataTableFrameProps<TData>) {
  return (
    <div className="space-y-4">
      {toolbar}
      {beforeCard}
      <Card id={cardId} className={cardClassName}>
        <CardHeader className="py-5">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
        {showPagination && (
          <CardFooter className="border-t py-4">
            <DataTablePagination table={table} />
          </CardFooter>
        )}
      </Card>
    </div>
  );
}
