import { useEffect, useState } from "react";

// ==========================================================================
// Props
// ==========================================================================
type LoadingIndicatorProps = {
  text?: string; // Text hiển thị (ví dụ: "🔍 Đang phân tích...")
};

// ==========================================================================
// Component LoadingIndicator - Hiển thị animation loading với progress bar giả
// ==========================================================================
const LoadingIndicator = ({
  text = "Đang xử lý...",
}: LoadingIndicatorProps) => {
  const [progress, setProgress] = useState(0);

  // Progress bar giả - tăng dần từ 0% đến 90%, sau đó chậm lại
  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((prev) => {
        // Tăng nhanh lúc đầu, chậm dần khi gần 90%
        if (prev < 30) return prev + 3;
        if (prev < 60) return prev + 2;
        if (prev < 85) return prev + 1;
        if (prev < 92) return prev + 0.3;
        return prev; // Dừng ở 92%
      });
    }, 100);

    return () => clearInterval(interval);
  }, []);

  // Reset progress khi text thay đổi (new step)
  useEffect(() => {
    setProgress(0);
  }, [text]);

  return (
    <div className="flex flex-col gap-2 p-3 bg-gray-100 rounded-lg max-w-[300px]">
      {/* Spinner + Text */}
      <div className="flex items-center gap-2">
        {/* CSS Spinner */}
        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-gray-700">{text}</span>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-1.5 bg-gray-300 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-blue-400 to-blue-600 transition-all duration-200 ease-out"
          style={{ width: `${Math.min(progress, 95)}%` }}
        />
      </div>
    </div>
  );
};

export default LoadingIndicator;
