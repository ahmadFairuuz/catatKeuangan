import { randomBytes, scryptSync } from 'node:crypto'
import readline from 'node:readline'

const SCRYPT_KEYLEN = 64
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 }

function hashPasscodeScrypt(passcode) {
  const saltHex = randomBytes(16).toString('hex')
  const derivedHex = scryptSync(
    passcode,
    saltHex,
    SCRYPT_KEYLEN,
    SCRYPT_OPTIONS,
  ).toString('hex')
  return `scrypt:${saltHex}:${derivedHex}`
}

function promptMasked(question) {
  process.stdout.write(question)
  const chars = []

  return new Promise((resolve, reject) => {
    const stdin = process.stdin
    stdin.setEncoding('utf8')
    stdin.resume()
    stdin.setRawMode(true)

    function cleanup() {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.removeListener('data', onData)
    }

    function onData(chunk) {
      if (chunk === '\x03') {
        cleanup()
        process.stdout.write('\nDibatalkan.\n')
        reject(new Error('ABORTED'))
        return
      }

      if (chunk.startsWith('\x1b')) {
        return
      }

      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          cleanup()
          process.stdout.write('\n')
          resolve(chars.join(''))
          return
        }

        if (ch === '\x7f' || ch === '\b') {
          if (chars.length > 0) {
            chars.pop()
            process.stdout.write('\b \b')
          }
          continue
        }

        if (ch.charCodeAt(0) >= 32) {
          chars.push(ch)
          process.stdout.write('*')
        }
      }
    }

    stdin.on('data', onData)
  })
}

async function readNonTtyInputs() {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  })
  const lines = []
  for await (const line of rl) {
    lines.push(line)
  }
  return [lines[0] ?? '', lines[1] ?? '']
}

async function main() {
  let password = ''
  let confirm = ''

  if (process.stdin.isTTY) {
    try {
      password = await promptMasked('Masukkan password baru: ')
      confirm = await promptMasked('Konfirmasi password baru: ')
    } catch (err) {
      if (err instanceof Error && err.message === 'ABORTED') {
        process.exit(130)
      }
      throw err
    }
  } else {
    ;[password, confirm] = await readNonTtyInputs()
  }

  if (!password) {
    console.error('Error: Password tidak boleh kosong.')
    process.exit(1)
  }

  if (password !== confirm) {
    console.error('Error: Konfirmasi password tidak cocok.')
    process.exit(1)
  }

  if (password.length < 8) {
    console.warn(
      'Peringatan: Panjang password kurang dari 8 karakter. Disarankan minimal 10-12 karakter.',
    )
  }

  const hash = hashPasscodeScrypt(password)
  console.log('\nHash scrypt berhasil dibuat! Copy baris ini ke .env dan Vercel Environment Variables:\n')
  console.log(`APP_PASSCODE_HASH=${hash}`)
  console.log(
    '\nCatatan: Hapus APP_PASSCODE lama setelah APP_PASSCODE_HASH terpasang, lalu redeploy Vercel.',
  )
}

void main()
