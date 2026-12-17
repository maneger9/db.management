import { PrismaClient } from '@prisma/client';
import { encryptECB } from './utils/crypto.js';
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
        const { name, inflowDate, path, phone, carModel, status } = req.body;
        const seq = Number(req.body.seq);

        if (!Number.isInteger(seq) || seq <= 0) {
            return res.status(400).json({ message: '사용자 정보가 올바르지 않습니다.' });
        }
        if (!name || !String(name).trim() || !phone) {
            return res.status(400).json({ message: '이름과 연락처는 필수 입력 항목입니다.' });
        }

        const cleanPhone = String(phone).replace(/\D/g, '');
        if (cleanPhone.length < 9 || cleanPhone.length > 11) {
            return res.status(400).json({ message: '전화번호는 9~11자리여야 합니다.' });
        }

        const existing = await prisma.user_db.findFirst({
            where: { seq, del_yn: 'N' },
        });
        if (!existing) {
            return res.status(404).json({ message: '수정할 사용자를 찾을 수 없습니다.' });
        }

        const duplicated = await prisma.user_db.findFirst({
            where: {
                name: String(name).trim(),
                phone: encryptECB(phone),
                del_yn: 'N',
                NOT: { seq },
            },
        });
        if (duplicated) {
            return res.status(409).json({ message: '같은 이름과 연락처로 저장된 사용자가 있습니다.' });
        }

        await prisma.user_db.update({
            where: { seq },
            data: {
                name: String(name).trim(),
                phone: encryptECB(phone),
                into_date: inflowDate || null,
                into_path: path || null,
                step: status || null,
                notice_car: carModel || null,
                update_date: new Date(),
            },
        });

        return res.status(200).json({ success: true });
    } catch (error) {
        console.error('DB Update Error:', error);
        return res.status(500).json({ message: '사용자 수정에 실패했습니다.' });
    }
}
