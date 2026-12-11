import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';

type WorkspaceState = {
  activeView: string;
  commandBarOpen: boolean;
  activity: string[];
};

const workspaceSlice = createSlice({
  name: 'workspace',
  initialState: { activeView: 'overview', commandBarOpen: false, activity: [] } as WorkspaceState,
  reducers: {
    setActiveView(state, action: PayloadAction<string>) {
      state.activeView = action.payload;
    },
    setCommandBarOpen(state, action: PayloadAction<boolean>) {
      state.commandBarOpen = action.payload;
    },
    addActivity(state, action: PayloadAction<string>) {
      state.activity.unshift(action.payload);
      state.activity = state.activity.slice(0, 50);
    },
  },
});

export const { setActiveView, setCommandBarOpen, addActivity } = workspaceSlice.actions;

export const makeStore = () => configureStore({
  reducer: { workspace: workspaceSlice.reducer },
});

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
