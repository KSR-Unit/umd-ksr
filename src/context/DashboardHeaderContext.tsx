'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export interface DashboardHeaderConfig {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

interface DashboardHeaderContextValue {
  header: DashboardHeaderConfig;
  setHeader: (next: DashboardHeaderConfig) => void;
}

const DashboardHeaderContext = createContext<DashboardHeaderContextValue>({
  header: {},
  setHeader: () => {},
});

export function DashboardHeaderProvider({ children }: { children: React.ReactNode }) {
  const [header, setHeader] = useState<DashboardHeaderConfig>({});
  return (
    <DashboardHeaderContext.Provider value={{ header, setHeader }}>
      {children}
    </DashboardHeaderContext.Provider>
  );
}

export function useDashboardHeaderState() {
  return useContext(DashboardHeaderContext).header;
}

export function useDashboardHeader(config: DashboardHeaderConfig, deps: React.DependencyList = []) {
  const { setHeader } = useContext(DashboardHeaderContext);
  useEffect(() => {
    setHeader(config);
    return () => setHeader({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
