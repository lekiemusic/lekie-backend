import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// 외부에서 이 함수를 호출할 때 실행되는 메인 루틴
Deno.serve(async (req) => {
  try {
    // 1. 설정값 불러오기
    // 환경 변수(Secrets)에 저장된 Jamendo 클라이언트 ID를 가져옵니다.
    const JAMENDO_CLIENT_ID = Deno.env.get('JAMENDO_CLIENT_ID')
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    // 2. Supabase 관리자 클라이언트 생성
    // Service Role Key를 사용하면 RLS(보안 규칙)를 우회하여 DB에 데이터를 쓸 수 있습니다.
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // 3. Jamendo API 호출 (최근 트랙 5개 요청 예시)
    const apiTarget = `https://api.jamendo.com/v3.0/tracks/?client_id=${JAMENDO_CLIENT_ID}&format=json&limit=100`

    const response = await fetch(apiTarget)

    // 만약 응답이 정상이 아니라면 에러를 던지도록 추가 (디버깅용)
    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Jamendo API 오류: ${response.status} - ${errorText.substring(0, 100)}`)
    }

    const json = await response.json()
    const tracks = json.results

    // 4. 데이터 가공 (API 응답을 우리 DB 테이블 구조에 맞게 변환)
    const rowsToInsert = tracks.map((track: any) => ({
      id: track.id,               // 고유 ID
      title: track.name,          // 곡 제목
      artist_name: track.artist_name,
      audio_url: track.audio,     // 음원 파일 주소
      image_url: track.image,      // 커버 이미지 주소
      duration: track.duration
    }))

    // 5. 데이터베이스 저장 (UPSERT)
    // 동일한 ID가 있으면 업데이트하고, 없으면 새로 추가합니다.
    const { data, error } = await supabase
        .from('jamendo_tracks')
        .upsert(rowsToInsert, { onConflict: 'id' })

    if (error) throw error

    return new Response(
        JSON.stringify({ message: "성공적으로 저장되었습니다.", count: rowsToInsert.length }),
        { headers: { "Content-Type": "application/json" }, status: 200 }
    )

  } catch (err) {
    return new Response(
        JSON.stringify({ error: err.message }),
        { headers: { "Content-Type": "application/json" }, status: 500 }
    )
  }
})