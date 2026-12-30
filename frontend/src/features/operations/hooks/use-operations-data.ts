import { useCallback, useState } from 'react';
import type { OperationRecord, OperationTypeRecord } from '../model/types';

export function useOperationsData() {
  const [operations, setOperations] = useState<OperationRecord[]>([]);
  const [operationTypes, setOperationTypes] = useState<OperationTypeRecord[]>([]);

  const loadOperations = useCallback(async () => {
    const [operationsResponse, typesResponse] = await Promise.all([
      fetch('/api/operations'),
      fetch('/api/operations/types'),
    ]);
    if (!operationsResponse.ok || !typesResponse.ok) {
      throw new Error('OPERATIONS_UNAVAILABLE');
    }

    const [nextOperations, nextTypes] = (await Promise.all([
      operationsResponse.json(),
      typesResponse.json(),
    ])) as [OperationRecord[], OperationTypeRecord[]];
    setOperations(nextOperations);
    setOperationTypes(nextTypes);
    return nextOperations;
  }, []);

  return {
    operations,
    operationTypes,
    setOperationTypes,
    loadOperations,
  };
}
