import { PageHeader } from '~/routes/admin/-components/page-header'
import { TweetDownloadForm } from '~/routes/admin/-components/tweet-download-form'

export const DownloaderPage = () => {
  return (
    <div>
      <PageHeader title="Téléchargeur" />
      <div className="py-10">
        <TweetDownloadForm />
      </div>
    </div>
  )
}
