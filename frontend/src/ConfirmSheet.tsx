import { useState } from "react";
import { errorText } from "./api";

/**
 * 한 번 더 묻는 확인 창입니다(되돌리기 어려운 일: 계정 막기 풀기·관리자 권한 주기·빼기·태그 지우기). 사진 가리기·계정 막기
 * 창과 같은 모양이고, request가 실패하면 창을 닫지 않고 오류를 보여 줍니다.
 */
export function ConfirmSheet({
  title,
  text,
  action,
  request,
  onClose,
  onDone,
}: {
  title: string;
  text: string;
  action: string;
  request: () => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await request();
      onDone();
    } catch (failure) {
      setError(errorText(failure, "처리하지 못했어요."));
      setIsSaving(false);
    }
  };
  return (
    <div className="sheet">
      <div className="dim" onClick={onClose} />
      <div className="modal reply">
        <div className="body">
          <h2>{title}</h2>
          <p className="mi">{text}</p>
          {error && <p className="a-error">{error}</p>}
          <div className="acts">
            <button className="btn" type="button" onClick={onClose}>
              취소
            </button>
            <button className="btn pri" type="button" disabled={isSaving} onClick={() => void submit()}>
              {action}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
