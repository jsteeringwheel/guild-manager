// แสดงทันทีตอนคลิกเข้าห้องกิลด์ ระหว่างรอ server component ดึงข้อมูล (Next Suspense)
export default function Loading() {
  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4">
      <div className="loading-box">
        <span className="loading-spinner" />
        <span className="loading-text">กำลังเข้าห้องกิลด์...</span>
      </div>
    </div>
  );
}
