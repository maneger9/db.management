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
        if (!Number.isInteger(seq) || seq <= 0) {
            return res.status(400).json({ message: '사용자 정보가 올바르지 않습니다.' });
        }

        const existing = await prisma.user_db.findFirst({
            where: { seq, del_yn: 'N' },
        });
        if (!existing) {
            return res.status(404).json({ message: '삭제할 사용자를 찾을 수 없습니다.' });
        }

        const now = new Date();
        await prisma.$transaction([
            prisma.user_note.updateMany({
                where: { user_db_seq: seq, del_yn: 'N' },
                data: { del_yn: 'Y', del_date: now, update_date: now },
            }),
            prisma.user_db.update({
                where: { seq },
                data: { del_yn: 'Y', del_date: now, update_date: now },
            }),
        ]);

        return res.status(200).json({ success: true });
    } catch (error) {
        console.error('DB Delete Error:', error);
        return res.status(500).json({ message: '사용자 삭제에 실패했습니다.' });
    }
}
