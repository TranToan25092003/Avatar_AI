import { createBrowserRouter, RouterProvider } from "react-router-dom";
import AvatarAI from "./pages/AvatarAI";
import AvatarDetect from "./pages/AvatarDetect";
import ExampleFaceDetectPage from "./pages/ExampleFaceDetectPage";

const router = createBrowserRouter([
  {
    path: "/",
    element: <AvatarAI></AvatarAI>,
  },
  {
    path: "/avatar-detect",
    element: <AvatarDetect></AvatarDetect>,
  },

  {
    path: "/example-face-detect",
    element: <ExampleFaceDetectPage></ExampleFaceDetectPage>,
  },
]);

function App() {
  return (
    <>
      <RouterProvider router={router}></RouterProvider>
    </>
  );
}

export default App;
