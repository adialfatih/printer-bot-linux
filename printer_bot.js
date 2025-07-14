const axios = require('axios');
const printer = require('pdf-to-printer');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// KONFIGURASI
const API_URL = 'https://sp.rdgjt.com/cetak'; // GANTI domain.com ke domain hosting Bos
const POLL_INTERVAL = 5000; // 5 detik
const DOWNLOAD_FOLDER = path.join(__dirname, 'pdf_downloads');
const PRINTER_NAME = 'Xprinter_XP-D4601B'; // pastikan sesuai nama printer di 'lpstat -p'

if (!fs.existsSync(DOWNLOAD_FOLDER)) {
    fs.mkdirSync(DOWNLOAD_FOLDER, { recursive: true });
}

async function pollingLoop() {
    console.log(`${API_URL}/pending /checking request`);
    try {
        const res = await axios.get(`${API_URL}/pending`);
        const jobs = res.data;

        for (let job of jobs) {
            console.log(`[INFO] Found job: id=${job.id}, file=${job.file_name}`);

            const fileUrl = `https://sp.rdgjt.com/public/pdf/${job.file_name}`;
            const localPath = path.join(DOWNLOAD_FOLDER, job.file_name);

            // Download PDF
            const writer = fs.createWriteStream(localPath);
            const response = await axios({
                url: fileUrl,
                method: 'GET',
                responseType: 'stream'
            });

            response.data.pipe(writer);

            await new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
            });

            console.log(`[INFO] Downloaded: ${localPath}`);

            // Cetak pakai pdf-to-printer
            try {
            // Jalankan perintah lpr secara langsung
                await new Promise((resolve, reject) => {
                    exec(`lpr -P ${PRINTER_NAME} "${localPath}"`, (error, stdout, stderr) => {
                        if (error) {
                            reject(new Error(stderr || error.message));
                        } else {
                            resolve();
                        }
                    });
                });

                console.log(`[SUCCESS] Printed file: ${job.file_name}`);

                await axios.get(`${API_URL}/mark_done/${job.id}`);
                console.log(`[INFO] Marked job ${job.id} as done`);

                fs.unlinkSync(localPath);
            } catch (printErr) {
                console.error(`[ERROR] Printing failed for ${job.file_name}:`, printErr.message);
            }
        }
    } catch (err) {
        console.error(`[ERROR] Polling error:`, err.message);
    }

    setTimeout(pollingLoop, POLL_INTERVAL);
}

pollingLoop();
