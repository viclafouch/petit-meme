import { DialogCancelButton } from '~/routes/admin/-components/dialog-cancel-button'
import { TweetImportPicker } from '~/routes/admin/-components/tweet-import-picker'
import { TweetLinkForm } from '~/routes/admin/-components/tweet-link-form'
import { useTweetLookup } from '~/routes/admin/-components/use-tweet-lookup'

type TweetImportFormProps = {
  onImported: (memeIds: string[]) => Promise<void>
}

export const TweetImportForm = ({ onImported }: TweetImportFormProps) => {
  const lookup = useTweetLookup()
  const { tweet, setTweet } = lookup

  if (tweet === null) {
    return (
      <TweetLinkForm lookup={lookup} cancelAction={<DialogCancelButton />} />
    )
  }

  return (
    <TweetImportPicker
      tweet={tweet}
      setTweet={setTweet}
      onImported={onImported}
      onChangeLink={() => {
        setTweet(null)
      }}
    />
  )
}
