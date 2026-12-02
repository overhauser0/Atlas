import QuickSparkView from '@/components/spark/QuickSparkView';
import { ToastProvider } from '@/components/ui/Toast';

export default function SparkPage() {
  return (
    <ToastProvider>
      <QuickSparkView />
    </ToastProvider>
  );
}
