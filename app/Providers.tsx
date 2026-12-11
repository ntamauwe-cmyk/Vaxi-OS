'use client';

import { useState, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { makeStore } from '../lib/store';

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#7c3aed' },
    secondary: { main: '#3b82f6' },
    background: { default: '#050816', paper: '#121826' },
    success: { main: '#10b981' },
    warning: { main: '#f59e0b' },
    error: { main: '#ef4444' },
    text: { primary: '#ffffff', secondary: '#b8c2d1' },
  },
  shape: { borderRadius: 5 },
  typography: { fontFamily: 'Inter, sans-serif' },
});

export function Providers({ children }: { children: ReactNode }) {
  const [store] = useState(makeStore);
  return (
    <Provider store={store}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </Provider>
  );
}
