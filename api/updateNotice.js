import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pkg from 'pg';
const { Pool } = pkg;

const pool = new Pool({ connectionString: process.env.POSTGRES_URL || process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: '허용되지 않은 요청입니다.' });
    }

    try {
        const seq = Number(req.body?.seq);
        const date = req.body?.date;
        const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

        if (!Number.isInteger(seq) || seq <= 0) {
            return res.status(400).json({ message: '상담 내역 정보가 올바르지 않습니다.' });
        }
        if (!date) {
            return res.status(400).json({ message: '상담 날짜를 입력해주세요.' });
        }
        if (!content) {
            return res.status(400).json({ message: '상담 내용을 입력해주세요.' });
        }

        const existing = await prisma.user_note.findFirst({
            where: { seq, del_yn: 'N' },
        });
        if (!existing) {
            return res.status(404).json({ message: '수정할 상담 내역을 찾을 수 없습니다.' });
        }

        await prisma.user_note.update({
            where: { seq },
            data: {
                tell_date: date,
                content,
                update_date: new Date(),
            },
        });

        return res.status(200).json({ success: true });
    } catch (error) {
        console.error('DB Update Error:', error);
        return res.status(500).json({ message: '상담 내역 수정에 실패했습니다.' });
    }
}
