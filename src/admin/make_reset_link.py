"""
비밀번호를 잊은 회원에게 보낼 1회용 재설정 링크 만들기 (관리자 전용 — 루트 .env 의 service_role 키 필요)

  python src/admin/make_reset_link.py user@example.com

- 메일은 발송되지 않는다. 출력된 링크를 동철님이 본인에게 직접 전달한다.
- 링크를 가진 사람이 그 계정의 비밀번호를 바꿀 수 있으므로 본인 외에는 전달 금지.
- 유효시간은 Supabase Auth 설정(기본 1시간), 1회용. 새로 만들면 이전 링크는 무효.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'collectors'))
from utils import get_supabase

SITE = 'https://stocksiya.com'


def main():
    if len(sys.argv) != 2 or '@' not in sys.argv[1]:
        sys.exit('사용법: python src/admin/make_reset_link.py 회원이메일')
    email = sys.argv[1].strip().lower()
    try:
        # 가입하지 않은 이메일이면 오류가 난다 (recovery 는 새 계정을 만들지 않음)
        res = get_supabase().auth.admin.generate_link({'type': 'recovery', 'email': email})
    except Exception as e:
        sys.exit(f'링크를 만들지 못했습니다 ({email}): {e}')
    print(f'\n{email} 비밀번호 재설정 링크 (1회용, 기본 1시간 유효)\n본인에게만 전달하세요.\n')
    print(f'{SITE}/#reset={res.properties.hashed_token}\n')


if __name__ == '__main__':
    main()
