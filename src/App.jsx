import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Browse from "./pages/Browse";
import LiveStream from "./pages/LiveStream";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import CreateStream from "./pages/CreateStream";
import StreamStudio from "./pages/StreamStudio";
import NotFound from "./pages/NotFound";
import Channel from "./pages/Channel";
import Settings from "./pages/Settings";
import ProtectedRoute from "./components/ProtectedRoute";

function App() {
  return (
    <BrowserRouter>
      <Routes>

        <Route path="/" element={<Home />} />
        <Route path="/browse" element={<Browse />} />
        <Route path="/live/:id" element={<LiveStream />} />
        <Route path="/embed/live/:id" element={<LiveStream embedded />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/channel/:username" element={<Channel />} />

        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Settings />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/create-stream"
          element={
            <ProtectedRoute>
              <CreateStream />
            </ProtectedRoute>
          }
        />

        <Route
          path="/studio/:id"
          element={
            <ProtectedRoute>
              <StreamStudio />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<NotFound />} />

      </Routes>
    </BrowserRouter>
  );
}

export default App;
